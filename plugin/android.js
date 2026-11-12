'use strict';

const path = require('path');
const { withAppBuildGradle } = require('./config-plugins');
const { relativeToPackageFile } = require('./paths');

const BEGIN =
    '// @generated begin shake-debug-files (Shake config plugin, do not edit)';
const END = '// @generated end shake-debug-files';
// The Gradle script of this package that does the upload, the same one an app without Expo applies by hand.
const GRADLE_SCRIPT = 'scripts/upload-debug-files-android.gradle';

function withShakeAndroid(config, options) {
    if (!options.uploadDebugFiles) return config;
    return withAppBuildGradle(config, (cfg) => {
        if (cfg.modResults.language !== 'groovy') {
            console.warn(
                '[@shakebugs/react-native-shake] android/app/build.gradle is not Groovy, the debug files are not uploaded from the Android build.'
            );
            return cfg;
        }
        cfg.modResults.contents = setBlock(
            cfg.modResults.contents,
            uploadBlock({
                scriptPath: relativeScriptPath(
                    path.join(cfg.modRequest.platformProjectRoot, 'app')
                ),
                failBuildOnError: options.failBuildOnError,
            })
        );
        return cfg;
    });
}

// Replaces the block of an earlier run, so prebuild without --clean does not add it twice.
function setBlock(contents, block) {
    const start = contents.indexOf(BEGIN);
    const end = contents.indexOf(END);
    const base =
        start !== -1 && end > start
            ? contents.slice(0, start) +
              contents.slice(end + END.length).replace(/^\n/, '')
            : contents;
    return `${base.replace(/\n*$/, '\n')}\n${block}`;
}

// Relative to the app module, like the paths of the React Native template, so the project does not depend on this machine.
function relativeScriptPath(appDir) {
    return relativeToPackageFile(appDir, GRADLE_SCRIPT);
}

function groovyQuote(value) {
    return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

// The script registers a task per non-debug variant, run after its bundle/assemble task: by then the source map, the R8
// mapping and the merged manifest (with the version of this build) exist.
function uploadBlock({ scriptPath, failBuildOnError }) {
    return [
        BEGIN,
        ...(failBuildOnError ? ['ext.shakeFailBuildOnError = true'] : []),
        `apply from: ${groovyQuote(scriptPath)}`,
        END,
        '',
    ].join('\n');
}

module.exports = { withShakeAndroid, uploadBlock, setBlock };
