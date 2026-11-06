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

To get readable JavaScript stack traces from release builds, upload the debug files of the build to Shake
after building: the source map, and the native files (R8 mapping on Android, dSYM on iOS).
Run `upload-symbols` from the **example** directory. In an app, the same command is `npx shake-upload-symbols`.
The version is read from the build output (Android merged manifest, iOS archive `Info.plist`).

Use the api key of the React Native app for that platform. Android and iOS have different keys.
Skip the upload if crash reporting is disabled in the app.

### Staging

Android:
```
yarn run build:android:stg
SHAKE_API_KEY=<react-native-android-staging-key> node ../bin/upload-symbols.js --os android --app-id com.shakebugs.react.example.rc --endpoint-url https://api.stage.staging5h4k3.com
```

iOS:
```
yarn run build:ios:stg
SHAKE_API_KEY=<react-native-ios-staging-key> node ../bin/upload-symbols.js --os ios --app-id com.shakebugs.rn.example.rc --endpoint-url https://api.stage.staging5h4k3.com
```

### Production

Android:
```
yarn run build:android:prd
SHAKE_API_KEY=<react-native-android-production-key> node ../bin/upload-symbols.js --os android --app-id com.shakebugs.react.example
```

iOS:
```
yarn run build:ios:prd
SHAKE_API_KEY=<react-native-ios-production-key> node ../bin/upload-symbols.js --os ios --app-id com.shakebugs.rn.example
```

By default the command finds the source map in `android/app/build/generated/sourcemaps/react/<variant>` and
`ios/build/sourcemaps` (the example's "Bundle React Native code and images" phase writes it there through
`SOURCEMAP_FILE`), the only mapping file in `android/app/build/outputs/mapping`, and the only archive directly in `ios/build`.
If it finds more than one, pass `--variant <name>`, `--mapping <file>`, `--sourcemap <file>` or
`--archive <path to .xcarchive>`. Only the dSYM of the app is uploaded, add `--all-dsyms` for the frameworks too.
`--app-id` is required. `--version-name` and `--version-code` are optional and override what is read from the build.

Builds without an archive (`react-native run-ios`, `expo run:ios`, `xcodebuild build`) leave the app and its dSYM in
Xcode's DerivedData (`.../Build/Products/Release-iphoneos`). Pass them yourself, the version cannot be read there:
`--dsym <folder or .app.dSYM> --version-name <name> --version-code <build number>`.
On Android the version is read from the merged manifest of the variant, in
`android/app/build/intermediates/merged_manifests/<variant>`. APK and bundle (`bundleRelease`) builds both write it.
Run `node ../bin/upload-symbols.js --help` for all options.

### Expo

Expo apps produce the same native build outputs (`npx expo prebuild` generates `android/` and `ios/`), so the command reads the same files. What differs is where the build runs and how the upload is started.

#### Config plugin (recommended)

Add the plugin of the SDK to `app.json`:

```json
{ "expo": { "plugins": ["@shakebugs/react-native-shake"] } }
```

`expo prebuild` (EAS Build runs it) then changes the native projects:

- iOS: the "Bundle React Native code and images" phase writes the source map to `ios/build/sourcemaps/main.jsbundle.map`, and a last build phase, "Upload Shake debug files", uploads that map and the dSYM of the app after an archive build (`xcodebuild archive`, Xcode's Product > Archive, EAS Build). Other iOS builds are skipped.
- Android: a task `shakeUploadDebugFiles<Variant>` is added for every variant that is not debug and runs after `assemble<Variant>` and `bundle<Variant>`. It calls the command above with `--variant`. The R8 mapping is uploaded only if R8 is on (`android.enableProguardInReleaseBuilds` of `expo-build-properties`).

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

`npx expo run:android --variant release`: after the build, run `npx shake-upload-symbols --os android --app-id <application id>` from the project root, as above. With the plugin and `SHAKE_API_KEY_ANDROID` set, the Gradle task does it for you.

#### Without the plugin

Run the command yourself after the build, as above. A build on EAS runs on a remote worker, so its files are not on your machine and the plugin is the way to upload them. `eas build --local` keeps them on your machine.

Not verified yet on a real Xcode archive or EAS build: the Xcode phase order, the dSYM and the `Info.plist` being ready when the "Upload Shake debug files" phase runs, and the Gradle task on the EAS worker. The Expo docs do not say what is kept on the worker, which is why the upload runs inside the native build.
