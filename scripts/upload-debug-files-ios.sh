#!/bin/sh
# Uploads the dSYM and the JavaScript source map of a build to Shake, after every build that creates them.
#
# Add a Run Script build phase to your app target, as the last phase, with this script:
#
#   /bin/sh "$SRCROOT/../node_modules/@shakebugs/react-native-shake/scripts/upload-debug-files-ios.sh"
#
# and this Input File (it makes Xcode run the phase after the dSYM is written):
#
#   $(DWARF_DSYM_FOLDER_PATH)/$(DWARF_DSYM_FILE_NAME)/Contents/Resources/DWARF/$(EXECUTABLE_NAME)
#
# The source map is written by the "Bundle React Native code and images" phase when it exports SOURCEMAP_FILE, set it to
# $SRCROOT/build/sourcemaps/main.jsbundle.map or export SHAKE_SOURCEMAP_FILE with its path before running this script.
# A build that does not bundle the JavaScript (a debug build served by Metro) has no source map, only its dSYM is
# uploaded, and only if the build creates one.
#
# Does nothing without the api key of your iOS app in SHAKE_API_KEY_IOS (or SHAKE_API_KEY). Builds that are not
# archives say nothing when there is nothing to upload. A failed upload only prints a message, set
# SHAKE_FAIL_BUILD_ON_ERROR=1 to fail the build instead. Other environment variables: SHAKE_APP_ID_IOS (default: the bundle identifier of the target), SHAKE_ENDPOINT_URL.
#
# This is the same upload as `npx shake-upload-symbols --os ios`, run by the build.

# Builds that are not archives (a run from Xcode) say nothing when there is nothing to upload.
log() {
  if [ "$ACTION" = "install" ]; then
    echo "$@"
  fi
}

if [ -f "$PODS_ROOT/../.xcode.env" ]; then
  . "$PODS_ROOT/../.xcode.env"
fi
if [ -f "$PODS_ROOT/../.xcode.env.local" ]; then
  . "$PODS_ROOT/../.xcode.env.local"
fi
NODE="${NODE_BINARY:-node}"

APP_ID="${SHAKE_APP_ID_IOS:-$PRODUCT_BUNDLE_IDENTIFIER}"
API_KEY="${SHAKE_API_KEY_IOS:-$SHAKE_API_KEY}"
if [ -z "$API_KEY" ]; then
  log "SHAKE_SCRIPT: SHAKE_API_KEY_IOS is not set, debug files are not uploaded."
  exit 0
fi

SOURCEMAP="${SHAKE_SOURCEMAP_FILE:-${SOURCEMAP_FILE:-$SRCROOT/build/sourcemaps/main.jsbundle.map}}"
DSYM="$DWARF_DSYM_FOLDER_PATH/$DWARF_DSYM_FILE_NAME"

# The source map is the one of this build only if the build put the bundle into the app. A debug build served by Metro
# does not, and the source map file can be left from an earlier release build.
if [ "$ACTION" != "install" ] && [ ! -f "$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/main.jsbundle" ]; then
  SOURCEMAP=""
fi
if [ -n "$SOURCEMAP" ] && [ ! -f "$SOURCEMAP" ]; then
  SOURCEMAP=""
fi
if [ ! -d "$DSYM" ]; then
  DSYM=""
fi
if [ -z "$SOURCEMAP" ] && [ -z "$DSYM" ]; then
  log "SHAKE_SCRIPT: no source map or dSYM found, debug files are not uploaded."
  exit 0
fi

# The version of the app as it is in this build.
INFO_PLIST="$TARGET_BUILD_DIR/$INFOPLIST_PATH"
VERSION_NAME=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$INFO_PLIST" 2>/dev/null || echo "$MARKETING_VERSION")
VERSION_CODE=$(/usr/libexec/PlistBuddy -c "Print :CFBundleVersion" "$INFO_PLIST" 2>/dev/null || echo "$CURRENT_PROJECT_VERSION")

SDK_DIR=$(cd "$(dirname "$0")/.." && pwd)
if [ ! -f "$SDK_DIR/bin/upload-symbols.js" ]; then
  echo "SHAKE_SCRIPT: bin/upload-symbols.js of @shakebugs/react-native-shake was not found, debug files are not uploaded."
  exit 0
fi

set -- --os ios --app-id "$APP_ID" --version-name "$VERSION_NAME" --version-code "$VERSION_CODE"
if [ -n "$SOURCEMAP" ]; then
  set -- "$@" --sourcemap "$SOURCEMAP"
fi
if [ -n "$DSYM" ]; then
  set -- "$@" --dsym "$DSYM"
fi
if [ -n "$SHAKE_ENDPOINT_URL" ]; then
  set -- "$@" --endpoint-url "$SHAKE_ENDPOINT_URL"
fi
SHAKE_API_KEY="$API_KEY" "$NODE" "$SDK_DIR/bin/upload-symbols.js" "$@"
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  echo "SHAKE_SCRIPT: upload failed (exit code $STATUS)."
  case "$SHAKE_FAIL_BUILD_ON_ERROR" in
    1|true) exit "$STATUS" ;;
  esac
  exit 0
fi

exit 0
