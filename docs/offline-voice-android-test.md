# Offline voice Android smoke test

The real x86_64 Android emulator passed the isolated engine smoke test on 2026-12-21. Models were downloaded over HTTPS from the public catalog, checked against their expected byte count and SHA256 digest, and installed in a separate test directory. No microphone recording or robot command was involved.

Passed: cancellation and partial-file cleanup; model-in-use removal guard; Whisper Tiny and Vosk English loading and fixture transcription; model removal. The fixture is the upstream whisper.cpp `samples/jfk.wav` shipped only in the test APK.

Whisper Tiny transcript: “And so my fellow Americans ask not what your country can do for you ask what you can do for your country.” Inference took 12,906 ms on this emulator. This is not a measurement of phone performance or Arabic/French accuracy.

Vosk English transcript: “and so my fellow americans as not what your country can do for you ask what you can do for your country”.

The emulator's default virtual DNS could not resolve the model host. The successful rerun used the local CONNECT helper at `scripts/voice-test-proxy.py` with emulator-only Android proxy settings. TLS remained end to end with normal certificate validation. No production phone network or security setting was modified.

The test runner is `dev.marwane.hexapod.OfflineVoiceTestRunner`. Newer Wi-Fi-only policy and UI changes still require their final build/QA pass. On-phone installation and latest physical screenshots are deferred at the user's request until the USB phone is reconnected.
