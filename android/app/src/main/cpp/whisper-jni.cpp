#include <jni.h>
#include <whisper.h>
#include <atomic>
#include <algorithm>
#include <memory>
#include <string>
#include <vector>

static std::atomic<bool> cancelled{false};
extern "C" JNIEXPORT void JNICALL
Java_dev_marwane_hexapod_WhisperEngine_nativeCancel(JNIEnv *, jclass) { cancelled.store(true); }
extern "C" JNIEXPORT void JNICALL
Java_dev_marwane_hexapod_WhisperEngine_nativePrepare(JNIEnv *, jclass) { cancelled.store(false); }

extern "C" JNIEXPORT jstring JNICALL
Java_dev_marwane_hexapod_WhisperEngine_nativeTranscribe(JNIEnv *env, jclass, jstring model, jfloatArray samples, jstring language) {
    const char *path_chars = env->GetStringUTFChars(model, nullptr);
    const char *language_chars = env->GetStringUTFChars(language, nullptr);
    const std::string path(path_chars), lang(language_chars);
    env->ReleaseStringUTFChars(model, path_chars);
    env->ReleaseStringUTFChars(language, language_chars);
    const jsize length = env->GetArrayLength(samples);
    if (length < 1600 || length > 16 * 16000) {
        env->ThrowNew(env->FindClass("java/lang/IllegalArgumentException"), "Use a short speech clip of at most 16 seconds.");
        return nullptr;
    }
    try {
        if (cancelled.load()) {
            env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), "Recognition cancelled.");
            return nullptr;
        }
        std::vector<float> pcm(length);
        env->GetFloatArrayRegion(samples, 0, length, pcm.data());
        auto context_params = whisper_context_default_params();
        context_params.use_gpu = false;
        std::unique_ptr<whisper_context, decltype(&whisper_free)> context(
            whisper_init_from_file_with_params(path.c_str(), context_params), whisper_free);
        if (!context) {
            env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), "Whisper could not load this model. Remove it and install it again.");
            return nullptr;
        }
        auto params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
        params.n_threads = 4;
        params.translate = false;
        params.language = lang.c_str();
        params.no_context = true;
        params.no_timestamps = true;
        params.single_segment = true;
        params.print_realtime = false;
        params.print_progress = false;
        params.print_timestamps = false;
        params.print_special = false;
        params.abort_callback = [](void *) { return cancelled.load(); };
        params.abort_callback_user_data = nullptr;
        if (whisper_full(context.get(), params, pcm.data(), length) != 0) {
            env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), cancelled.load() ? "Recognition cancelled." : "Whisper could not transcribe this clip.");
            return nullptr;
        }
        std::string text;
        for (int i = 0; i < whisper_full_n_segments(context.get()); ++i) text += whisper_full_get_segment_text(context.get(), i);
        // Construct Java UTF-8 through String(byte[], UTF_8), including Arabic text.
        jbyteArray bytes = env->NewByteArray(static_cast<jsize>(text.size()));
        env->SetByteArrayRegion(bytes, 0, static_cast<jsize>(text.size()), reinterpret_cast<const jbyte *>(text.data()));
        jclass string_class = env->FindClass("java/lang/String");
        jmethodID constructor = env->GetMethodID(string_class, "<init>", "([BLjava/lang/String;)V");
        jstring encoding = env->NewStringUTF("UTF-8");
        return static_cast<jstring>(env->NewObject(string_class, constructor, bytes, encoding));
    } catch (const std::bad_alloc &) {
        env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), "Not enough memory for this model. Try Whisper Tiny or Vosk.");
        return nullptr;
    } catch (const std::exception &) {
        env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), "Offline recognition could not finish.");
        return nullptr;
    }
}
