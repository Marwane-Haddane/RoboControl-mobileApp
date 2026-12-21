package dev.marwane.hexapod;

/** Small JNI adapter for the pinned, unmodified whisper.cpp CPU library. */
public final class WhisperEngine {
    private static final boolean AVAILABLE;
    static {
        boolean loaded;
        try { System.loadLibrary("robovoice"); loaded = true; }
        catch (UnsatisfiedLinkError error) { loaded = false; }
        AVAILABLE = loaded;
    }
    private WhisperEngine() {}
    public static boolean available() { return AVAILABLE; }
    public static String transcribe(String path, float[] pcm, String language) {
        if (!AVAILABLE) throw new IllegalStateException("Whisper is unavailable on this phone's processor.");
        return nativeTranscribe(path, pcm, language).trim();
    }
    public static void cancel() { if (AVAILABLE) nativeCancel(); }
    public static void prepare() { if (AVAILABLE) nativePrepare(); }
    private static native String nativeTranscribe(String path, float[] pcm, String language);
    private static native void nativeCancel();
    private static native void nativePrepare();
}
