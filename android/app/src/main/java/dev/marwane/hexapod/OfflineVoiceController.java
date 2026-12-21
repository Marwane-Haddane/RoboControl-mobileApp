package dev.marwane.hexapod;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.content.SharedPreferences;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import java.io.IOException;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/** Records short, explicitly requested clips and transcribes entirely on this phone. */
final class OfflineVoiceController {
    interface Progress { void send(int id, String phase); }
    static final int MICROPHONE_PERMISSION=74;
    private static final int SAMPLE_RATE=16000, MAX_SAMPLES=12*SAMPLE_RATE;
    private static final class Session {
        final int id;
        final OfflineModelStore.Spec spec;
        final String language;
        final AtomicBoolean cancelled=new AtomicBoolean(), stop=new AtomicBoolean();
        volatile AudioRecord recorder;
        boolean replied, started;
        Session(int id, OfflineModelStore.Spec spec, String language) { this.id=id; this.spec=spec; this.language=language; }
    }
    private final Activity activity;
    private final VoiceController.Reply reply;
    private final Progress progress;
    private final OfflineModelStore models;
    private final SharedPreferences preferences;
    private final Handler main=new Handler(Looper.getMainLooper());
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private Session current;
    private boolean closed;

    OfflineVoiceController(Activity activity, VoiceController.Reply reply, Progress progress) {
        this.activity=activity; this.reply=reply; this.progress=progress; this.models=new OfflineModelStore(activity);
        preferences=activity.getSharedPreferences("voice-models",Activity.MODE_PRIVATE);
    }
    boolean busy() { return current!=null; }
    void modelAction(String action, int id, String model, boolean wifiOnly) {
        try {
            if (action.equals("voiceInstallModel")) models.install(model,preferences.getBoolean("wifiOnly",true));
            else if (action.equals("voiceRemoveModel")) models.remove(model);
            else if (action.equals("voiceCancelDownload")) models.cancelDownload(model);
            else if (action.equals("voiceSetDownloadPolicy")) preferences.edit().putBoolean("wifiOnly",wifiOnly).apply();
            JSONObject extra=new JSONObject().put("models",models.catalog()).put("wifiOnly",preferences.getBoolean("wifiOnly",true));
            reply.send(id,true,null,extra);
        } catch (Exception error) { reply.send(id,false,error.getMessage(),null); }
    }
    void listen(int id, String model, String locale) {
        if (closed) { fail(id,"Reopen the app to start recognition."); return; }
        if (current!=null) { fail(id,"The previous speech session is still finishing. Try again shortly."); return; }
        OfflineModelStore.Spec spec;
        try { spec=OfflineModelStore.find(model); }
        catch (IllegalArgumentException error) { fail(id,error.getMessage()); return; }
        String language=Locale.forLanguageTag(locale).getLanguage();
        if (!Arrays.asList("en","fr","ar").contains(language)) { fail(id,"Choose English, French or Arabic."); return; }
        if (!spec.language.equals("multilingual") && !spec.language.equals(language)) { fail(id,"Choose a model for the selected language, or a multilingual Whisper model."); return; }
        if (!models.installed(spec)) { fail(id,"Install the selected speech model first."); return; }
        if (spec.engine.equals("whisper") && !WhisperEngine.available()) { fail(id,"Whisper is unavailable on this phone's processor."); return; }
        current=new Session(id,spec,language);
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MICROPHONE_PERMISSION);
        } else start(current);
    }
    void microphonePermissionResult(boolean granted) {
        if (current==null) return;
        if (granted && !closed) start(current);
        else { fail(current.id,"Microphone permission is needed to recognise speech on this phone."); current=null; }
    }
    private void start(Session session) {
        if (session.started || session.cancelled.get()) return;
        session.started=true;
        if (session.spec.engine.equals("whisper")) WhisperEngine.prepare();
        worker.execute(() -> {
            String text=null, error=null;
            boolean acquired=false;
            try {
                if (session.cancelled.get()) throw new IOException("Recognition cancelled.");
                acquired=models.acquire(session.spec);
                if (!acquired) throw new IOException("The speech model is unavailable. Check its installation.");
                short[] pcm=record(session);
                if (session.cancelled.get()) throw new IOException("Recognition cancelled.");
                progress.send(session.id,"processing");
                if (session.spec.engine.equals("whisper")) {
                    float[] audio=new float[pcm.length];
                    double energy=0;
                    for (int i=0;i<pcm.length;i++) { audio[i]=pcm[i]/32768f; energy+=(double)audio[i]*audio[i]; }
                    if (Math.sqrt(energy/pcm.length)<0.001) throw new IOException("No speech was detected. Speak closer to the phone and try again.");
                    text=WhisperEngine.transcribe(models.path(session.spec).getAbsolutePath(),audio,session.language);
                } else {
                    try (Model model=new Model(models.path(session.spec).getAbsolutePath()); Recognizer recognizer=new Recognizer(model,SAMPLE_RATE)) {
                        StringBuilder transcript=new StringBuilder();
                        for (int offset=0;offset<pcm.length;offset+=4000) {
                            if (session.cancelled.get()) throw new IOException("Recognition cancelled.");
                            short[] chunk=Arrays.copyOfRange(pcm,offset,Math.min(pcm.length,offset+4000));
                            if (recognizer.acceptWaveForm(chunk,chunk.length)) transcript.append(new JSONObject(recognizer.getResult()).optString("text")).append(' ');
                        }
                        transcript.append(new JSONObject(recognizer.getFinalResult()).optString("text"));
                        text=transcript.toString().trim();
                    }
                }
                if (text==null || text.trim().isEmpty()) throw new IOException("No speech was recognised. Try again.");
                text=text.trim();
                if (text.length()>512) throw new IOException("The transcript is too long. Try a shorter command.");
            } catch (Exception failure) {
                error=failure.getMessage()==null ? "Offline recognition could not finish. Try a smaller model." : failure.getMessage();
            } catch (OutOfMemoryError failure) {
                error="Not enough memory. Try Whisper Tiny or a Vosk pack.";
            } catch (LinkageError failure) {
                error="This offline engine is unavailable on the phone's processor.";
            } finally {
                if (acquired) models.release(session.spec);
            }
            String result=text, problem=error;
            main.post(() -> finish(session,result,problem));
        });
    }
    private short[] record(Session session) throws IOException {
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED) throw new IOException("Microphone permission is needed to record speech.");
        int minimum=AudioRecord.getMinBufferSize(SAMPLE_RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
        if (minimum<=0) throw new IOException("This phone cannot record the required audio format.");
        AudioRecord recorder=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,SAMPLE_RATE,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT,Math.max(minimum,8192));
        session.recorder=recorder;
        short[] audio=new short[MAX_SAMPLES], chunk=new short[2048]; int total=0;
        try {
            if (recorder.getState()!=AudioRecord.STATE_INITIALIZED) throw new IOException("The microphone could not start. Check its permission and other audio apps.");
            if (session.cancelled.get()) throw new IOException("Recognition cancelled.");
            recorder.startRecording();
            progress.send(session.id,"recording");
            while (total<audio.length && !session.cancelled.get() && !session.stop.get()) {
                int count=recorder.read(chunk,0,Math.min(chunk.length,audio.length-total));
                if (count<0) throw new IOException("Microphone recording stopped unexpectedly.");
                if (count==0) continue;
                System.arraycopy(chunk,0,audio,total,count); total+=count;
            }
        } finally {
            session.recorder=null;
            try { if (recorder.getRecordingState()==AudioRecord.RECORDSTATE_RECORDING) recorder.stop(); } catch (RuntimeException ignored) {}
            recorder.release();
        }
        if (total<1600) throw new IOException("Record a short spoken command before finishing.");
        return Arrays.copyOf(audio,total);
    }
    void stopRecording(int id) {
        if (current!=null) current.stop.set(true);
        reply.send(id,true,null,null);
    }
    void cancel(int id) {
        Session session=current;
        if (session==null || session.id!=id) return;
        session.cancelled.set(true); session.stop.set(true); WhisperEngine.cancel();
        if (!session.replied) { session.replied=true; fail(id,"Recognition cancelled."); }
        if (!session.started) current=null;
    }
    private void finish(Session session, String text, String error) {
        if (current!=session) return;
        current=null;
        if (closed || session.replied) return;
        if (session.cancelled.get()) { fail(session.id,"Recognition cancelled."); return; }
        if (error!=null) { fail(session.id,error); return; }
        try { reply.send(session.id,true,null,new JSONObject().put("text",text)); }
        catch (org.json.JSONException failure) { fail(session.id,"The transcript could not be read."); }
    }
    private void fail(int id, String error) { reply.send(id,false,error,null); }
    void pause() { if (current!=null && current.started) cancel(current.id); }
    void destroy() {
        closed=true;
        if (current!=null) cancel(current.id);
        models.destroy(); worker.shutdownNow();
    }
}
