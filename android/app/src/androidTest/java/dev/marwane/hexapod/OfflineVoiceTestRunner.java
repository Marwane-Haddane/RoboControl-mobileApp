package dev.marwane.hexapod;

import android.app.Instrumentation;
import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.os.Bundle;
import org.json.JSONArray;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;
import java.io.*;
import java.util.Arrays;
import java.util.Locale;

/** Real Android engine/download smoke test. Uses an isolated test storage directory. */
public final class OfflineVoiceTestRunner extends Instrumentation {
    @Override public void onCreate(Bundle arguments) { super.onCreate(arguments); start(); }
    private void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    @Override public void onStart() {
        Bundle report=new Bundle();
        OfflineModelStore store=null;
        try {
            File isolated=new File(getTargetContext().getFilesDir(),"offline-voice-test");
            check(isolated.isDirectory() || isolated.mkdirs(),"Cannot create isolated test storage.");
            Context context=new ContextWrapper(getTargetContext()) { @Override public File getFilesDir() { return isolated; } };
            store=new OfflineModelStore(context);
            check(WhisperEngine.available(),"Whisper JNI library did not load.");
            check(store.catalog().length()==4,"Model catalog is incomplete.");
            try { OfflineModelStore.find("../escape"); throw new AssertionError("Unknown model accepted."); } catch (IllegalArgumentException expected) {}
            OfflineModelStore.Spec tiny=OfflineModelStore.find("whisper-tiny"), english=OfflineModelStore.find("vosk-en");
            store.remove(tiny.id); store.remove(english.id);
            store.install(tiny.id); store.cancelDownload(tiny.id);
            waitIdle(store,tiny.id,30000);
            check(!store.installed(tiny),"A cancelled download became installed.");
            store.install(tiny.id); waitInstalled(store,tiny,240000);
            check(store.acquire(tiny),"Installed Whisper model cannot be acquired.");
            try { store.remove(tiny.id); throw new AssertionError("Model in use was removed."); } catch (IOException expected) {}
            store.release(tiny);
            short[] pcm=fixture();
            float[] floats=new float[pcm.length]; for (int i=0;i<pcm.length;i++) floats[i]=pcm[i]/32768f;
            long started=System.currentTimeMillis();
            String whisper=WhisperEngine.transcribe(store.path(tiny).getAbsolutePath(),floats,"en");
            report.putLong("whisperMilliseconds",System.currentTimeMillis()-started);
            check(whisper.toLowerCase(Locale.ROOT).contains("country"),"Whisper returned an unexpected fixture transcript: "+whisper);
            report.putString("whisperTranscript",whisper);
            store.install(english.id); waitInstalled(store,english,180000);
            StringBuilder vosk=new StringBuilder();
            try (Model model=new Model(store.path(english).getAbsolutePath()); Recognizer recognizer=new Recognizer(model,16000)) {
                for (int offset=0;offset<pcm.length;offset+=4000) {
                    short[] chunk=Arrays.copyOfRange(pcm,offset,Math.min(offset+4000,pcm.length));
                    if (recognizer.acceptWaveForm(chunk,chunk.length)) vosk.append(new JSONObject(recognizer.getResult()).optString("text")).append(' ');
                }
                vosk.append(new JSONObject(recognizer.getFinalResult()).optString("text"));
            }
            check(vosk.toString().toLowerCase(Locale.ROOT).contains("country"),"Vosk returned an unexpected fixture transcript: "+vosk);
            report.putString("voskTranscript",vosk.toString());
            store.remove(tiny.id); store.remove(english.id);
            check(!store.installed(tiny) && !store.installed(english),"Removing a model failed.");
            report.putString("stream","PASSED: real HTTPS downloads, verification, cancellation, model-in-use guard, Whisper and Vosk fixture transcription, removal.\n"+report);
            finish(Activity.RESULT_OK,report);
        } catch (Throwable error) {
            StringWriter stack=new StringWriter(); error.printStackTrace(new PrintWriter(stack));
            report.putString("stream","FAILED: "+stack); finish(Activity.RESULT_CANCELED,report);
        } finally { if (store!=null) store.destroy(); }
    }
    private JSONObject entry(OfflineModelStore store,String id) throws Exception {
        JSONArray catalog=store.catalog();
        for (int i=0;i<catalog.length();i++) if (catalog.getJSONObject(i).getString("id").equals(id)) return catalog.getJSONObject(i);
        throw new AssertionError("Missing model: "+id);
    }
    private void waitIdle(OfflineModelStore store,String id,long timeout) throws Exception {
        long deadline=System.currentTimeMillis()+timeout;
        while (System.currentTimeMillis()<deadline) {
            String status=entry(store,id).getString("status");
            if (!status.equals("downloading") && !status.equals("installing")) return;
            Thread.sleep(100);
        }
        throw new AssertionError("Download cancellation timed out.");
    }
    private void waitInstalled(OfflineModelStore store,OfflineModelStore.Spec spec,long timeout) throws Exception {
        long deadline=System.currentTimeMillis()+timeout;
        while (System.currentTimeMillis()<deadline) {
            JSONObject model=entry(store,spec.id);
            if (model.getString("status").equals("installed")) return;
            if (model.has("error")) throw new AssertionError(model.getString("error"));
            Thread.sleep(250);
        }
        throw new AssertionError("Model download timed out: "+spec.id);
    }
    private short[] fixture() throws IOException {
        byte[] bytes;
        try (InputStream input=getContext().getAssets().open("jfk.wav"); ByteArrayOutputStream output=new ByteArrayOutputStream()) {
            byte[] buffer=new byte[8192]; int count; while ((count=input.read(buffer))!=-1) output.write(buffer,0,count); bytes=output.toByteArray();
        }
        int data=-1,length=0;
        for (int offset=12;offset+8<=bytes.length;) {
            int size=(bytes[offset+4]&255)|((bytes[offset+5]&255)<<8)|((bytes[offset+6]&255)<<16)|((bytes[offset+7]&255)<<24);
            if (size<0 || offset+8L+size>bytes.length) throw new IOException("Invalid WAV fixture.");
            if (bytes[offset]=='d' && bytes[offset+1]=='a' && bytes[offset+2]=='t' && bytes[offset+3]=='a') { data=offset+8; length=size; break; }
            offset+=8+size+(size&1);
        }
        if (data<0) throw new IOException("Missing fixture audio data.");
        short[] pcm=new short[length/2];
        for (int i=0;i<pcm.length;i++) pcm[i]=(short)((bytes[data+i*2]&255)|((bytes[data+i*2+1]&255)<<8));
        return pcm;
    }
}
