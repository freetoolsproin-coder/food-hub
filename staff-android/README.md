# FoodHub Staff for Android

The app bundles the Admin and Hotel web portals. The **Server** button switches between the hosted FoodHub service and a separate USB test server. The two modes keep their sign-ins in separate Android WebView stores by origin.

## Test on a connected phone

1. Run `node staff-android/start-test-api.mjs` from the repository root. This starts the sample hotel and separate staff accounts. The passwords are in `server/data/foodhub-staff-test-credentials.json` and must be changed at first sign-in.
2. Connect an Android device with USB debugging enabled and run `adb reverse tcp:4002 tcp:4002` on the computer.
3. Open the installed app, choose **Server → This computer over USB**, then choose **Admin** or **Hotel** and sign in with its test account.

**Hosted FoodHub** uses your existing online staff accounts. The USB credentials belong to the test server.

## Build the test APK

With the repository dependencies installed, run `pwsh -File staff-android/build.ps1 -Output C:\path\FoodHub-Staff.apk`. Set `JAVA_HOME` and `ANDROID_HOME` or pass `-JavaHome` and `-AndroidSdk`. The build uses JDK 17, Android platform `android-37.0`, and Build Tools `37.0.0`. Keep the local test signing key under `%LOCALAPPDATA%\FoodHub\staff-signing` to sign future updates from this Windows account.
