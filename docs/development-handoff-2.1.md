# RoboContol Android 2.1.0

The selected Controllers design 2 is implemented in the Android app. It includes generated mascot and tool artwork, illustrated profile rows, tool filtering, and JSON import. The app also includes the revised Home, Smart buttons, Terminal, Devices, Voice Lab, and Speech models screens.

The phone reports version 2.1.0, build 18. Its installed APK matches `releases/RoboContol-2.1.0-android-debug.apk` by SHA-256 `1D6E8E2C9CCA06C7AFF075C7B63B7CE46B92ABE538BFB961226F844AD207E62A`.

The combined gallery is `C:/1Project/me/Documents/Market Projects/RoboControl/RoboContol-App-Evolution.html`. It contains Version 1, generated redesign references, and 30 raw physical-phone captures from `UI Screenshots/Version 2/2.1.0`. The capture manifest records the screenshots in display order.

Whisper Tiny/Base and Vosk English/French are downloaded with size and SHA-256 verification. The Android native engines were exercised on an emulator using a sample recording. See `offline-voice-android-test.md`. Live microphone, physical robot outputs, and camera streams remain dependent on device permissions and compatible hardware.

Android assembly, lint, TypeScript, 14 logic tests, native transport tests, 3 camera example tests, and all 17 browser interaction tests passed on the final run. The protected carousel momentum test showed intermittent failures in earlier full-suite runs.
