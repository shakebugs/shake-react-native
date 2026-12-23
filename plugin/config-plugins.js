'use strict';

// The helpers of Expo's config plugin API. `expo/config-plugins` is there in every Expo app, `@expo/config-plugins` is the
// package behind it. The plugin runs only during `expo prebuild`, so apps without Expo never load this file.
function load() {
    for (const name of ['expo/config-plugins', '@expo/config-plugins']) {
        try {
            return require(name);
        } catch (error) {
            if (error.code !== 'MODULE_NOT_FOUND') throw error;
        }
    }
    throw new Error(
        '@shakebugs/react-native-shake: the config plugin needs Expo (expo/config-plugins), which was not found.'
    );
}

module.exports = load();
