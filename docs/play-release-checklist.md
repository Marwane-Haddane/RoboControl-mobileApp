# RoboContol 2.1.4 Play release

## Built and verified
- Upload bundle: releases/play/RoboContol-2.1.4-upload.aab, version code 22, target API 36.
- Phone update: releases/RoboContol-2.1.4-android-debug.apk. Installed over the existing app without clearing data. Installed APK SHA-256 matches the local APK.
- Release Gradle build, lint and bundletool validation completed. The phone passed system Back tests for the car remote, voice screens and project forms, and the hexapod header Back test. The app process remained alive.
- All 18 UI tests, 14 logic tests, native transport tests and 3 camera example tests passed.
- Screen entry animations respect reduced motion. Artwork was resized for phone display and preloaded. Original images are retained in artwork-originals.
- Release Gradle build and lint completed. All arm64-v8a and x86_64 native ELF load segments have 16 KiB alignment. Test on a 16 KiB device before submission.
- The bundle uses a locally generated upload key. Play App Signing will use a separate app signing key unless configured otherwise.

## Before submission
1. Review rights to the Freenove-derived material. The parent kit LICENSE.txt specifies CC BY-NC-SA 3.0. docs/asset-prompts.md records that generated hexapod art used the kit photo as reference. Review images, copied material and protocol references for applicable terms, attribution and share-alike obligations. Obtain permission for commercial use or replace affected material with independently created or properly licensed work. Do not assume generated derivatives are automatically cleared.
2. Supply a developer contact email. Add the email to docs/privacy-policy.html and publish the policy at a public, stable HTTPS URL. The in-app policy links to the developer LinkedIn profile and the Play listing. Review the policy and Data safety answers against actual behavior and all third-party services.
3. Create the Play Console app and enroll in Play App Signing. Keep the upload keystore and password backed up securely. The password.dpapi file is bound to this Windows account. The key and protected password are in the user's .robocontol-signing directory outside the repository. A DPAPI file alone is not a portable backup.
4. Complete listing, content rating, target audience, ads declaration, app access, data safety and privacy policy forms. Check current Play requirements in Console. New personal accounts may need a closed test with at least 12 opted-in testers for 14 continuous days before applying for production access.
5. Test on physical devices and supported hardware, including Bluetooth permissions and reconnect, Wi-Fi camera streams, motor stop behavior, microphone and offline models. Test release builds through an internal track and inspect the pre-launch report.
6. Capture and review a complete set of current store screenshots. The 2.1.1 set is available for reference; the 2.1.4 capture is incomplete.
7. Upload the AAB to an internal test track first. The phone currently has a debug-signed build. A Play-signed install cannot normally replace it in place; export projects before uninstalling if switching signing identities.

## Build
On this Windows account run scripts/build-play-release.ps1 from PowerShell. It reads the protected upload password locally. Never commit the signing directory or print the password. Increment versionCode and update output names for subsequent releases.

## Official references
- https://developer.android.com/google/play/requirements/target-sdk
- https://developer.android.com/guide/practices/page-sizes
- https://developer.android.com/studio/publish/app-signing
- https://support.google.com/googleplay/android-developer/answer/9859455
- https://support.google.com/googleplay/android-developer/answer/10787469
- https://support.google.com/googleplay/android-developer/answer/14151465
