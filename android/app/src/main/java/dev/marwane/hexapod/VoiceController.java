package dev.marwane.hexapod;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognitionSupport;
import android.speech.RecognitionSupportCallback;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.Locale;
import java.util.Set;

/** Owns the Android speech services. Call from the activity's main thread. */
final class VoiceController {
    static final int SYSTEM_RECOGNITION = 72;
    static final int MICROPHONE_PERMISSION = 73;

    interface Reply {
        void send(int id, boolean ok, String error, JSONObject extra);
    }

    private final Activity activity;
    private final Reply reply;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable microphoneTimeout = () -> finishOffline("Listening timed out. Try again.", null);
    private final Runnable speakerTimeout = () -> stopSpeaking("Speech playback timed out.");
    private SpeechRecognizer microphone;
    private SpeechRecognizer modelService;
    private int systemId;
    private int offlineId;
    private String offlineLocale;
    private TextToSpeech speaker;
    private boolean speakerReady;
    private int speakerId;
    private Runnable pendingPlayback;

    VoiceController(Activity activity, Reply reply) {
        this.activity = activity;
        this.reply = reply;
    }
    boolean busy() { return systemId!=0 || offlineId!=0 || speakerId!=0; }

    private Intent recognitionIntent(String locale) {
        return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    }

    void listen(int id, String locale, boolean offline) {
        if (systemId != 0 || offlineId != 0) {
            fail(id, "A speech session is already open.");
            return;
        }
        stopSpeaking("Speech playback stopped.");
        if (!offline) {
            try {
                activity.startActivityForResult(recognitionIntent(locale)
                    .putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak a device command"), SYSTEM_RECOGNITION);
                systemId = id;
            } catch (ActivityNotFoundException | SecurityException error) {
                fail(id, "Enable a speech recognition service in Android settings.");
            }
            return;
        }
        if (!hasOfflineService()) {
            fail(id, "On-device recognition is unavailable. Try System recognizer or type a command.");
            return;
        }
        offlineId = id;
        offlineLocale = locale;
        if (activity.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MICROPHONE_PERMISSION);
        } else {
            startOffline();
        }
    }

    void microphonePermissionResult(boolean granted) {
        if (offlineId == 0) return;
        if (granted) startOffline();
        else finishOffline("Microphone access is needed for on-device recognition.", null);
    }

    private void startOffline() {
        if (Build.VERSION.SDK_INT < 31) {
            finishOffline("On-device recognition requires Android 12 or newer.", null);
            return;
        }
        try {
            SpeechRecognizer recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
            microphone = recognizer;
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType, Bundle params) {}
                @Override public void onResults(Bundle results) {
                    if (microphone != recognizer) return;
                    String text = first(results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION));
                    finishOffline(text == null ? "No speech was recognized." : null, text);
                }
                @Override public void onError(int error) {
                    if (microphone == recognizer) finishOffline(recognitionError(error), null);
                }
            });
            recognizer.startListening(recognitionIntent(offlineLocale));
            main.postDelayed(microphoneTimeout, 22000);
        } catch (RuntimeException error) {
            finishOffline("The on-device recognizer could not start. Check Android speech settings.", null);
        }
    }

    private String recognitionError(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                return "This language is unavailable offline. Check its model or choose another language.";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "No speech was recognized. Try speaking again.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Allow microphone access in Android app settings.";
            default:
                return "The on-device recognizer could not finish. Check the language model and try again.";
        }
    }

    void systemResult(int resultCode, Intent data) {
        int id = systemId;
        systemId = 0;
        if (id == 0) return;
        String text = resultCode == Activity.RESULT_OK && data != null
            ? first(data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)) : null;
        if (text == null) fail(id, "No speech was recognized.");
        else sendText(id, text);
    }

    private static String first(ArrayList<String> results) {
        return results == null || results.isEmpty() ? null : results.get(0);
    }

    void cancel(int session) {
        if (offlineId == session) finishOffline("Listening cancelled.", null);
        if (speakerId == session) stopSpeaking("Speech playback stopped.");
    }

    private void finishOffline(String error, String text) {
        int id = offlineId;
        offlineId = 0;
        main.removeCallbacks(microphoneTimeout);
        SpeechRecognizer recognizer = microphone;
        microphone = null;
        if (recognizer != null) recognizer.destroy();
        if (id == 0) return;
        if (error == null) sendText(id, text);
        else fail(id, error);
    }

    private boolean hasOfflineService() {
        return Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(activity);
    }

    private SpeechRecognizer modelService() {
        if (Build.VERSION.SDK_INT < 31) throw new IllegalStateException("On-device recognition requires Android 12 or newer.");
        if (modelService == null) modelService = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity);
        return modelService;
    }

    void modelStatus(int id, String locale) {
        if (!hasOfflineService()) { status(id, "unavailable"); return; }
        if (Build.VERSION.SDK_INT < 33) { status(id, "settings"); return; }
        try {
            modelService().checkRecognitionSupport(recognitionIntent(locale), activity.getMainExecutor(),
                new RecognitionSupportCallback() {
                    @Override public void onSupportResult(RecognitionSupport support) {
                        if (hasLocale(support.getInstalledOnDeviceLanguages(), locale)) status(id, "installed");
                        else if (hasLocale(support.getPendingOnDeviceLanguages(), locale)) status(id, "pending");
                        else if (hasLocale(support.getSupportedOnDeviceLanguages(), locale)) status(id, "downloadable");
                        else if (support.getInstalledOnDeviceLanguages().isEmpty()
                            && support.getPendingOnDeviceLanguages().isEmpty()
                            && support.getSupportedOnDeviceLanguages().isEmpty()) status(id, "unknown");
                        else status(id, "unsupported");
                    }
                    @Override public void onError(int error) {
                        status(id, error == SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED ? "unsupported" : "unknown");
                    }
                });
        } catch (RuntimeException error) {
            status(id, "unknown");
        }
    }

    private boolean hasLocale(Iterable<String> languages, String locale) {
        for (String language : languages) {
            String tag = language.replace('_', '-');
            if (tag.equalsIgnoreCase(locale) || tag.equalsIgnoreCase(Locale.forLanguageTag(locale).getLanguage())) return true;
        }
        return false;
    }

    void downloadModel(int id, String locale) {
        if (!hasOfflineService()) { status(id, "unavailable"); return; }
        if (Build.VERSION.SDK_INT < 33) { status(id, "settings"); return; }
        try {
            modelService().triggerModelDownload(recognitionIntent(locale));
            status(id, "requested");
        } catch (RuntimeException error) {
            fail(id, "The speech service could not request this model. Open speech settings to check availability.");
        }
    }

    void openSettings(int id, boolean voices) {
        Intent intent = new Intent(voices ? TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA : Settings.ACTION_VOICE_INPUT_SETTINGS);
        try {
            if (voices && speaker != null) intent.setPackage(speaker.getDefaultEngine());
            activity.startActivity(intent);
            reply.send(id, true, null, null);
        } catch (ActivityNotFoundException | SecurityException error) {
            fail(id, voices ? "Open Text-to-speech in Android settings and install voice data from your chosen engine."
                : "Search Android settings for Offline speech recognition or Voice input.");
        }
    }

    void speak(int id, String locale, String text) {
        if (offlineId != 0 || systemId != 0) { fail(id, "Finish listening before playing speech."); return; }
        if (text.trim().isEmpty() || text.length() > 512) { fail(id, "Enter a transcript of up to 512 characters."); return; }
        stopSpeaking("Speech playback stopped.");
        speakerId = id;
        main.postDelayed(speakerTimeout, 22000);
        pendingPlayback = () -> play(id, locale, text);
        if (speakerReady) runPendingPlayback();
        else if (speaker == null) {
            speaker = new TextToSpeech(activity, result -> main.post(() -> onSpeakerReady(result)));
        }
    }

    private void onSpeakerReady(int result) {
        if (speaker == null) return;
        speakerReady = result == TextToSpeech.SUCCESS;
        if (!speakerReady) {
            speaker.shutdown();
            speaker = null;
            finishSpeech(speakerId, "Enable a text-to-speech engine in Android settings.");
            return;
        }
        speaker.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) { main.post(() -> finishSpeech(Integer.parseInt(id), null)); }
            @Override public void onError(String id) {
                main.post(() -> finishSpeech(Integer.parseInt(id), "Speech playback failed. Check the installed voice data."));
            }
        });
        runPendingPlayback();
    }

    private void runPendingPlayback() {
        Runnable playback = pendingPlayback;
        pendingPlayback = null;
        if (playback != null) playback.run();
    }

    private void play(int id, String languageTag, String text) {
        Locale locale = Locale.forLanguageTag(languageTag);
        Set<Voice> voices = speaker.getVoices();
        Voice voice = voices == null ? null : voices.stream()
            .filter(candidate -> candidate.getLocale().getLanguage().equals(locale.getLanguage()))
            .filter(candidate -> !candidate.isNetworkConnectionRequired()
                && (candidate.getFeatures() == null
                    || !candidate.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))
            .max(Comparator.comparing((Voice candidate) -> candidate.getLocale().equals(locale))
                .thenComparingInt(Voice::getQuality).thenComparing(Voice::getName)).orElse(null);
        if (voice == null || speaker.setVoice(voice) != TextToSpeech.SUCCESS) {
            finishSpeech(id, "Install an offline text-to-speech voice for this language, then try again.");
        } else if (speaker.speak(text, TextToSpeech.QUEUE_FLUSH, null, Integer.toString(id)) != TextToSpeech.SUCCESS) {
            finishSpeech(id, "Speech playback could not start.");
        }
    }

    private void stopSpeaking(String error) {
        if (speakerId == 0) return;
        finishSpeech(speakerId, error);
        if (speaker != null) speaker.stop();
    }

    private void finishSpeech(int id, String error) {
        if (id == 0 || id != speakerId) return;
        speakerId = 0;
        pendingPlayback = null;
        main.removeCallbacks(speakerTimeout);
        reply.send(id, error == null, error, null);
    }

    private void status(int id, String status) { sendValue(id, "status", status); }
    private void sendText(int id, String text) { sendValue(id, "text", text); }
    private void sendValue(int id, String key, String value) {
        JSONObject extra = new JSONObject();
        try { extra.put(key, value); } catch (org.json.JSONException error) { fail(id, "Speech service response unavailable."); return; }
        reply.send(id, true, null, extra);
    }
    private void fail(int id, String error) { reply.send(id, false, error, null); }

    void pause() {
        if (microphone != null) finishOffline("Listening stopped when the app moved to the background.", null);
        stopSpeaking("Speech playback stopped.");
    }

    void destroy() {
        finishOffline("Listening stopped.", null);
        stopSpeaking("Speech playback stopped.");
        if (modelService != null) { modelService.destroy(); modelService = null; }
        if (speaker != null) { speaker.shutdown(); speaker = null; }
        speakerReady = false;
    }
}
