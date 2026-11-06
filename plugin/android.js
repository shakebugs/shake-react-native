'use strict';

const { withAppBuildGradle } = require('./config-plugins');

const BEGIN =
    '// @generated begin shake-debug-files (Shake config plugin, do not edit)';
const END = '// @generated end shake-debug-files';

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
                defaultAppId: cfg.android?.package ?? '',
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

function groovyQuote(value) {
    return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

// A task per release variant, run after its bundle/assemble task: by then the source map, the R8 mapping and the
// merged manifest (with the version of this build) exist. It runs the CLI of the SDK.
function uploadBlock({ defaultAppId, failBuildOnError }) {
    return [
        BEGIN,
        'androidComponents {',
        '    onVariants(selector().all()) { variant ->',
        "        if (variant.buildType == 'debug') return",
        '        def variantName = variant.name',
        '        def taskSuffix = variantName.substring(0, 1).toUpperCase() + variantName.substring(1)',
        '        def upload = tasks.register("shakeUploadDebugFiles${taskSuffix}", Exec) {',
        "            group = 'shake'",
        '            description = "Uploads the source map and the native debug files of ${variantName} to Shake."',
        `            ignoreExitValue = ${failBuildOnError ? 'false' : 'true'}`,
        '            workingDir = rootProject.projectDir.parentFile',
        '            doFirst {',
        "                def node = System.getenv('NODE_BINARY') ?: 'node'",
        "                def sdkPackage = [node, '-p', \"require.resolve('@shakebugs/react-native-shake/package.json')\"].execute(null, workingDir).text.trim()",
        '                if (!sdkPackage) {',
        "                    logger.warn('SHAKE_SCRIPT: @shakebugs/react-native-shake was not found, debug files are not uploaded.')",
        '                    throw new org.gradle.api.tasks.StopExecutionException()',
        '                }',
        `                def appId = System.getenv('SHAKE_APP_ID_ANDROID') ?: ${groovyQuote(defaultAppId)}`,
        "                def args = [new File(sdkPackage).parent + '/bin/upload-symbols.js', '--os', 'android', '--app-id', appId,",
        "                            '--variant', variantName, '--project-dir', workingDir.absolutePath]",
        "                if (System.getenv('SHAKE_ENDPOINT_URL')) args += ['--endpoint-url', System.getenv('SHAKE_ENDPOINT_URL')]",
        "                def apiKey = System.getenv('SHAKE_API_KEY_ANDROID')",
        "                if (apiKey) environment('SHAKE_API_KEY', apiKey)",
        '                commandLine([node] + args)',
        '            }',
        '        }',
        '        tasks.matching { it.name == "assemble${taskSuffix}" || it.name == "bundle${taskSuffix}" }.configureEach {',
        '            finalizedBy(upload)',
        '        }',
        '    }',
        '}',
        END,
        '',
    ].join('\n');
}

module.exports = { withShakeAndroid, uploadBlock, setBlock };
