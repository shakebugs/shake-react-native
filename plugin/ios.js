'use strict';

const { withXcodeProject } = require('./config-plugins');
const { relativeToPackageFile } = require('./paths');

const BUNDLE_PHASE = 'Bundle React Native code and images';
const UPLOAD_PHASE = 'Upload Shake debug files';
const PLUGIN_MARKER = '# Added by the Shake config plugin';
// Where the bundle phase writes the final Hermes source map, and where the upload phase reads it from.
// The option iosSourceMapPath changes it, it is a shell string and may use build settings such as $SRCROOT.
const DEFAULT_SOURCEMAP_FILE = '$SRCROOT/build/sourcemaps/main.jsbundle.map';
// The build phase script of this package that does the upload, the same one an app without Expo runs by hand.
const XCODE_SCRIPT = 'scripts/upload-debug-files-ios.sh';

function withShakeIos(config, options) {
    return withXcodeProject(config, (cfg) => {
        const project = cfg.modResults;
        const sourceMapPath =
            options.iosSourceMapPath ?? DEFAULT_SOURCEMAP_FILE;
        patchBundlePhase(project, options, sourceMapPath);
        if (options.uploadDebugFiles) {
            setUploadPhase(
                project,
                uploadScript({
                    scriptPath: relativeScriptPath(
                        cfg.modRequest.platformProjectRoot
                    ),
                    failBuildOnError: options.failBuildOnError,
                    sourceMapPath,
                })
            );
        }
        return cfg;
    });
}

// React Native writes a source map only when SOURCEMAP_FILE is set in the "Bundle React Native code and images" phase.
function patchBundlePhase(project, options, sourceMapPath) {
    const phase = project.pbxItemByComment(
        BUNDLE_PHASE,
        'PBXShellScriptBuildPhase'
    );
    if (!phase) {
        console.warn(
            `[@shakebugs/react-native-shake] The "${BUNDLE_PHASE}" build phase was not found, the source map is not written.`
        );
        return;
    }
    const script = JSON.parse(phase.shellScript);
    if (script.includes(PLUGIN_MARKER)) return;
    if (script.includes('SOURCEMAP_FILE')) {
        // With iosSourceMapPath the app has said where its source map is, so there is nothing to warn about.
        if (options.iosSourceMapPath !== undefined) return;
        console.warn(
            `[@shakebugs/react-native-shake] The "${BUNDLE_PHASE}" build phase already sets SOURCEMAP_FILE, it is left as it is.` +
                (options.uploadDebugFiles
                    ? ` The debug files are uploaded from ${sourceMapPath}: set SOURCEMAP_FILE to that path, or pass the path of your source map as the plugin option "iosSourceMapPath".`
                    : '')
        );
        return;
    }
    phase.shellScript = JSON.stringify(
        [
            PLUGIN_MARKER,
            `export SOURCEMAP_FILE="${sourceMapPath}"`,
            'mkdir -p "$(dirname "$SOURCEMAP_FILE")"',
            '',
            script,
        ].join('\n')
    );
}

// A last build phase. Xcode lists the dSYM as its input, which makes it run after the dSYM is written.
function setUploadPhase(project, script) {
    const existing = project.pbxItemByComment(
        UPLOAD_PHASE,
        'PBXShellScriptBuildPhase'
    );
    if (existing) {
        existing.shellScript = JSON.stringify(script);
        return;
    }
    const { buildPhase } = project.addBuildPhase(
        [],
        'PBXShellScriptBuildPhase',
        UPLOAD_PHASE,
        project.getFirstTarget().uuid,
        {
            shellPath: '/bin/sh',
            shellScript: script,
            inputPaths: [
                '"$(DWARF_DSYM_FOLDER_PATH)/$(DWARF_DSYM_FILE_NAME)/Contents/Resources/DWARF/$(EXECUTABLE_NAME)"',
            ],
        }
    );
    // The library quotes the script without escaping it.
    buildPhase.shellScript = JSON.stringify(script);
    buildPhase.alwaysOutOfDate = 1;
}

// Relative to $SRCROOT (the ios folder), so the project does not depend on this machine.
function relativeScriptPath(iosDir) {
    return relativeToPackageFile(iosDir, XCODE_SCRIPT);
}

// The script reads the Xcode build settings of the phase, so the phase only says where the source map is.
function uploadScript({
    scriptPath,
    failBuildOnError,
    sourceMapPath = DEFAULT_SOURCEMAP_FILE,
}) {
    return [
        '# Added by the Shake config plugin. Uploads the dSYM and the source map of a build to Shake, after every build that creates them.',
        '# Does nothing without SHAKE_API_KEY_IOS (or SHAKE_API_KEY) in the environment.',
        `export SHAKE_SOURCEMAP_FILE="${sourceMapPath}"`,
        ...(failBuildOnError ? ['export SHAKE_FAIL_BUILD_ON_ERROR=1'] : []),
        `/bin/sh "$SRCROOT/${scriptPath}"`,
        '',
    ].join('\n');
}

module.exports = { withShakeIos, uploadScript };
