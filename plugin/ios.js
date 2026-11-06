'use strict';

const { withXcodeProject } = require('./config-plugins');

const BUNDLE_PHASE = 'Bundle React Native code and images';
const UPLOAD_PHASE = 'Upload Shake debug files';
const PLUGIN_MARKER = '# Added by the Shake config plugin';
// Where the bundle phase writes the final Hermes source map, and where the upload phase reads it from.
// The option iosSourceMapPath changes it, it is a shell string and may use build settings such as $SRCROOT.
const DEFAULT_SOURCEMAP_FILE = '$SRCROOT/build/sourcemaps/main.jsbundle.map';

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
                    defaultAppId: cfg.ios?.bundleIdentifier ?? '',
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

function shellQuote(value) {
    return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function uploadScript({
    defaultAppId,
    failBuildOnError,
    sourceMapPath = DEFAULT_SOURCEMAP_FILE,
}) {
    return [
        '# Added by the Shake config plugin. Uploads the dSYM and the source map of an archive build to Shake.',
        '# Does nothing for other builds, or without SHAKE_API_KEY_IOS (or SHAKE_API_KEY) in the environment.',
        'if [ "$ACTION" != "install" ]; then',
        '  exit 0',
        'fi',
        '',
        'if [[ -f "$PODS_ROOT/../.xcode.env" ]]; then',
        '  source "$PODS_ROOT/../.xcode.env"',
        'fi',
        'if [[ -f "$PODS_ROOT/../.xcode.env.local" ]]; then',
        '  source "$PODS_ROOT/../.xcode.env.local"',
        'fi',
        'NODE="${NODE_BINARY:-node}"',
        '',
        `DEFAULT_APP_ID=${shellQuote(defaultAppId)}`,
        'APP_ID="${SHAKE_APP_ID_IOS:-$DEFAULT_APP_ID}"',
        'API_KEY="${SHAKE_API_KEY_IOS:-$SHAKE_API_KEY}"',
        'if [ -z "$API_KEY" ]; then',
        '  echo "SHAKE_SCRIPT: SHAKE_API_KEY_IOS is not set, debug files are not uploaded."',
        '  exit 0',
        'fi',
        'if [ -z "$APP_ID" ]; then',
        '  echo "SHAKE_SCRIPT: SHAKE_APP_ID_IOS is not set, debug files are not uploaded."',
        '  exit 0',
        'fi',
        '',
        `SOURCEMAP="${sourceMapPath}"`,
        'DSYM="$DWARF_DSYM_FOLDER_PATH/$DWARF_DSYM_FILE_NAME"',
        'if [ ! -f "$SOURCEMAP" ] || [ ! -d "$DSYM" ]; then',
        '  echo "SHAKE_SCRIPT: source map ($SOURCEMAP) or dSYM ($DSYM) not found, debug files are not uploaded."',
        '  exit 0',
        'fi',
        '',
        '# The version of the app as it is in this build (Expo and EAS set it in the project, EAS also bumps the build number).',
        'INFO_PLIST="$TARGET_BUILD_DIR/$INFOPLIST_PATH"',
        'VERSION_NAME=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$INFO_PLIST" 2>/dev/null || echo "$MARKETING_VERSION")',
        'VERSION_CODE=$(/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$INFO_PLIST" 2>/dev/null || echo "$CURRENT_PROJECT_VERSION")',
        '',
        'SDK_DIR=$(cd "$SRCROOT/.." && "$NODE" -p "require(\'path\').dirname(require.resolve(\'@shakebugs/react-native-shake/package.json\'))")',
        'if [ ! -f "$SDK_DIR/bin/upload-symbols.js" ]; then',
        '  echo "SHAKE_SCRIPT: @shakebugs/react-native-shake was not found, debug files are not uploaded."',
        '  exit 0',
        'fi',
        '',
        'set -- --os ios --app-id "$APP_ID" --sourcemap "$SOURCEMAP" --dsym "$DSYM" --version-name "$VERSION_NAME" --version-code "$VERSION_CODE"',
        'if [ -n "$SHAKE_ENDPOINT_URL" ]; then',
        '  set -- "$@" --endpoint-url "$SHAKE_ENDPOINT_URL"',
        'fi',
        'SHAKE_API_KEY="$API_KEY" "$NODE" "$SDK_DIR/bin/upload-symbols.js" "$@"',
        'STATUS=$?',
        'if [ "$STATUS" -ne 0 ]; then',
        '  echo "SHAKE_SCRIPT: upload failed (exit code $STATUS)."',
        failBuildOnError ? '  exit "$STATUS"' : '  exit 0',
        'fi',
        '',
    ].join('\n');
}

module.exports = { withShakeIos, uploadScript };
