'use strict';

const { createRunOncePlugin } = require('./config-plugins');
const { withShakeAndroid } = require('./android');
const { withShakeIos } = require('./ios');
const pkg = require('../package.json');

// Options (all optional):
//   uploadDebugFiles  true (default) adds the build steps that upload the debug files of release builds to Shake.
//                     They do nothing without SHAKE_API_KEY_ANDROID / SHAKE_API_KEY_IOS in the environment of the build.
//   failBuildOnError  false (default): a failed upload only prints a message. true: it fails the build.
//   iosSourceMapPath  Where the iOS bundle phase writes the source map and the upload reads it from. Default:
//                     $SRCROOT/build/sourcemaps/main.jsbundle.map. Set it to the SOURCEMAP_FILE the app already uses.
//
// The application id and the api key of each platform are read when the build runs (never written into the project):
//   SHAKE_APP_ID_ANDROID / SHAKE_APP_ID_IOS   default: the application id / bundle identifier of the build
//                                             (android.package / ios.bundleIdentifier of the app config)
//   SHAKE_API_KEY_ANDROID / SHAKE_API_KEY_IOS the api key of the React Native app for that platform
//   SHAKE_ENDPOINT_URL                        only to test against another backend
function withShake(config, props = {}) {
    const options = {
        uploadDebugFiles: props.uploadDebugFiles !== false,
        failBuildOnError: props.failBuildOnError === true,
        iosSourceMapPath: sourceMapPathOption(props.iosSourceMapPath),
    };
    config = withShakeAndroid(config, options);
    config = withShakeIos(config, options);
    return config;
}

// A shell string inside double quotes in the build phases, so quotes and command substitution are not allowed.
function sourceMapPathOption(value) {
    if (value === undefined) return undefined;
    if (
        typeof value !== 'string' ||
        value === '' ||
        /["`\\\n]|\$\(/.test(value)
    ) {
        throw new Error(
            '@shakebugs/react-native-shake: iosSourceMapPath must be a path (it may use build settings like $SRCROOT) without quotes, backslashes, backticks or $(...).'
        );
    }
    return value;
}

module.exports = createRunOncePlugin(withShake, pkg.name, pkg.version);
