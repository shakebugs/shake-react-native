# Shake React Native SDK example

## Installation

Before running the project make sure you have installed project packages from the **root** directory of the project:

`yarn install`

## Run

Now, you can run the project on Android or iOS by using one of the following commands from the **example** directory:

`yarn run android` - run Android staging build (alias)
`yarn run android:stg` - run Android staging build
`yarn run android:prd` - run Android production build

`yarn run ios` - run iOS staging build (alias)
`yarn run ios:stg` - run iOS staging build
`yarn run ios:prd` - run iOS production build

Note: you must use **Yarn** and Node 20.19.0+

## Crash reporting

To get readable JavaScript stack traces from release builds, upload the debug files of the build to Shake:
the source map, and the native files (R8 mapping on Android, dSYM on iOS).
Use the api key of the React Native app for that platform. Android and iOS have different keys.
Without a key nothing is uploaded.

### Upload during the build (recommended)

The build uploads the files itself, with the application id and the version of that build. The Android app of this example
applies `scripts/upload-debug-files-android.gradle` at the end of `android/app/build.gradle`, so every variant
(`stagingRelease`, ...) uploads the files its build creates after `assemble<Variant>` / `package<Variant>` / `bundle<Variant>` when `SHAKE_API_KEY_ANDROID` is set.
For iOS add a last Run Script build phase that runs `/bin/sh "$SRCROOT/../../scripts/upload-debug-files-ios.sh"`
(in an app: `$SRCROOT/../node_modules/@shakebugs/react-native-shake/scripts/upload-debug-files-ios.sh`), with the Input File
`$(DWARF_DSYM_FOLDER_PATH)/$(DWARF_DSYM_FILE_NAME)/Contents/Resources/DWARF/$(EXECUTABLE_NAME)`. It uploads after every build that creates the files (an archive, or a run from Xcode) when
`SHAKE_API_KEY_IOS` is set. A failed upload only prints a message, `SHAKE_FAIL_BUILD_ON_ERROR=1` fails the build.
`SHAKE_ENDPOINT_URL` points the upload to another backend, for example `https://api.stage.staging5h4k3.com`.
The scripts explain their options at the top.

### Upload with the command

The command is for uploading files by hand, for example to repeat a failed upload. It uploads the files you give it and
looks for nothing: pass the app id, the version of that build and the files. Run it from the **example** directory.
In an app, the same command is `npx shake-upload-symbols`.

Staging, Android (`--version-name` and `--version-code` are `versionName` and `versionCode` of the build, leave out `--mapping` if R8 is off):
```
SHAKE_API_KEY=<react-native-android-staging-key> node ../bin/upload-symbols.js --os android --app-id com.shakebugs.react.example.rc \
  --version-name 18.0.0 --version-code 1 \
  --sourcemap android/app/build/generated/sourcemaps/react/stagingRelease/index.android.bundle.map \
  --mapping android/app/build/outputs/mapping/stagingRelease/mapping.txt \
  --endpoint-url https://api.stage.staging5h4k3.com
```

Staging, iOS (`--version-name` and `--version-code` are `CFBundleShortVersionString` and `CFBundleVersion` of the app, `--dsym` is one `.dSYM` or a folder of them):
```
SHAKE_API_KEY=<react-native-ios-staging-key> node ../bin/upload-symbols.js --os ios --app-id com.shakebugs.rn.example.rc \
  --version-name 18.0.0 --version-code 1 \
  --sourcemap ios/build/sourcemaps/main.jsbundle.map \
  --dsym ios/build/example.xcarchive/dSYMs/ShakeRN.app.dSYM \
  --endpoint-url https://api.stage.staging5h4k3.com
```

Production: the same with the app ids `com.shakebugs.react.example` (Android) and `com.shakebugs.rn.example` (iOS), the production api keys,
the production build paths and no `--endpoint-url`. The example's "Bundle React Native code and images" phase writes the iOS source map to
`ios/build/sourcemaps` through `SOURCEMAP_FILE`. Run `node ../bin/upload-symbols.js --help` for all options.

### Expo

Expo apps produce the same native builds (`npx expo prebuild` generates `android/` and `ios/`), so the upload during the build above works for them too. The config plugin adds it to the native projects for you.

#### Config plugin (recommended)

Add the plugin of the SDK to `app.json`:

```json
{ "expo": { "plugins": ["@shakebugs/react-native-shake"] } }
```

`expo prebuild` (EAS Build runs it) then changes the native projects:

- iOS: the "Bundle React Native code and images" phase writes the source map to `ios/build/sourcemaps/main.jsbundle.map`, and a last build phase, "Upload Shake debug files", runs `scripts/upload-debug-files-ios.sh`, which uploads that map and the dSYM of the app after every build that creates them (`xcodebuild archive`, Xcode's Product > Archive, EAS Build, or a run from Xcode). A debug build served by Metro has no source map, so only its dSYM is uploaded.
- Android: a task `shakeUploadDebugFiles<Variant>` is added for every variant, debug included, and runs after `assemble<Variant>`, `package<Variant>` and `bundle<Variant>`. A debug variant uploads only if it creates a source map or an R8 mapping. It runs `scripts/upload-debug-files-android.gradle`, the same script an app without Expo applies by hand. The R8 mapping is uploaded only if R8 is on (`android.enableProguardInReleaseBuilds` of `expo-build-properties`).

The upload runs inside the native build, so it does not depend on where EAS keeps the build files, and the version is the one of that build, also with `appVersionSource: "remote"` and `autoIncrement`. The ids and keys are read when the build runs and are never written into the project:

| Environment variable | |
| --- | --- |
| `SHAKE_API_KEY_ANDROID`, `SHAKE_API_KEY_IOS` | Api key of the React Native app for that platform. Without it nothing is uploaded. |
| `SHAKE_APP_ID_ANDROID`, `SHAKE_APP_ID_IOS` | Application id / bundle identifier. Default: `android.package` / `ios.bundleIdentifier` of the app config. |
| `SHAKE_ENDPOINT_URL` | Only to test against another backend, for example `https://api.stage.staging5h4k3.com`. |

On EAS Build set them with `eas env:set` and use the environment in the build profile of `eas.json` (`"environment": "production"`). Use another environment (for example `preview`) for staging ids and keys:

```
eas env:set --name SHAKE_API_KEY_ANDROID --value <key> --environment production --visibility sensitive
eas env:set --name SHAKE_API_KEY_IOS --value <key> --environment production --visibility sensitive
```

Options, for example `["@shakebugs/react-native-shake", { "failBuildOnError": true }]`:

| Option | |
| --- | --- |
| `failBuildOnError` | `true` fails the build when an upload fails. Default `false`: only a message is printed. |
| `uploadDebugFiles` | `false` keeps only the source map setting of the iOS phase and adds no upload. |
| `iosSourceMapPath` | Where the iOS bundle phase writes the source map and the upload reads it from. Default `$SRCROOT/build/sourcemaps/main.jsbundle.map`. It may use build settings like `$SRCROOT`. |

If the bundle phase of the app already sets `SOURCEMAP_FILE`, the plugin leaves it. Pass the same path as `iosSourceMapPath`, otherwise the plugin prints a warning and the upload finds no source map at its default path.

#### Local build

`npx expo run:android --variant release` uploads after the build when the plugin is in the app config and `SHAKE_API_KEY_ANDROID` is set. A debug build uploads only the files it creates, and a debug variant usually creates none.

#### Without the plugin

Add the Gradle line and the Xcode build phase described above to the native projects yourself. A build on EAS runs on a remote worker, so its files are not on your machine and the plugin (or these build steps) is the way to upload them. `eas build --local` keeps them on your machine, where you can also use the command.

Tested on EAS Build and on local release builds, Android and iOS.
