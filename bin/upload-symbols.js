#!/usr/bin/env node
'use strict';

// Uploads the debug files of a release build to Shake, so crash reports of the app can be symbolicated.
//
//   npx shake-upload-symbols --os android --app-id com.example.app
//   npx shake-upload-symbols --os ios --app-id com.example.app
//
// Run it from the root of the React Native project after the release build. It sends the source map of the
// JavaScript bundle together with the native debug files: the R8 mapping on Android, the dSYM on iOS.

/* eslint-disable no-bitwise -- zip and crc32 are bit operations */
const { Buffer } = require('node:buffer');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const LOG_PREFIX = 'SHAKE_SCRIPT:';
const ENDPOINT_PATH = '/api/2.0/crash_reporting/app_debug_file';
const DEFAULT_ENDPOINT_URL = 'https://api.shakebugs.com';
const PLATFORM = 'ReactNative';

const USAGE = `
Uploads the JavaScript source map and the native debug files of a release build to Shake.

Usage: npx shake-upload-symbols --os <android|ios> --app-id <id> [options]

  --os <android|ios>        Platform of the build. Required.
  --app-id <id>             Application id (Android) or bundle identifier (iOS). Required.
  --api-key <key>           Api key of the React Native app for that platform. Defaults to the SHAKE_API_KEY
                            environment variable. Without a key nothing is uploaded.
  --version-name <name>     Default: read from the build output.
  --version-code <code>     Version code (Android) or build number (iOS). Default: read from the build output.
  --sourcemap <file>        Source map of the bundle. Default: the one the build wrote (see below).
  --bundle-name <name>      Name of the bundle the app loads, when it is not the name of the source map file.
  --project-dir <dir>       Root of the React Native project. Default: the current directory.
  --endpoint-url <url>      Default: ${DEFAULT_ENDPOINT_URL}.
  -h, --help                Shows this help.

Android:
  --variant <name>          Build variant, for example stagingRelease. Default: the only non-debug variant with a
                            source map in android/app/build/generated/sourcemaps/react.
  --mapping <file>          R8 mapping.txt. Default: android/app/build/outputs/mapping/<variant>/mapping.txt, if any.

iOS:
  --archive <path>          The .xcarchive. Default: the only one directly in ios/build.
  --dsym <dir>              Folder with the .dSYM bundles (or one .dSYM). Default: dSYMs of the archive.
                            With --dsym no archive is needed (for example after run-ios): pass --version-name
                            and --version-code too, and every dSYM in the folder is uploaded.
  --all-dsyms               Upload every dSYM of the archive, not only the one of the app.
  The source map exists only if SOURCEMAP_FILE is set in the "Bundle React Native code and images" build phase,
  for example to $SRCROOT/build/sourcemaps/main.jsbundle.map. Default: ios/build/sourcemaps, else the only
  main.jsbundle.map found in ios/build.

The upload is opt-in. Apps that turn crash reporting off with Shake.setCrashReportingEnabled(false) should not run it.
`;

const VALUE_OPTIONS = new Set([
    'os',
    'api-key',
    'app-id',
    'version-name',
    'version-code',
    'sourcemap',
    'bundle-name',
    'project-dir',
    'endpoint-url',
    'variant',
    'mapping',
    'archive',
    'dsym',
]);
const FLAG_OPTIONS = new Set(['help', 'all-dsyms']);

class UsageError extends Error {}
class UploadError extends Error {}

async function main(argv) {
    let options;
    try {
        options = parseArguments(argv);
    } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        console.error(`${LOG_PREFIX} ${error.message}\n${USAGE}`);
        return 64;
    }
    if (options.help) {
        process.stdout.write(USAGE);
        return 0;
    }

    try {
        if (options.os !== 'android' && options.os !== 'ios') {
            throw new UsageError('--os must be android or ios.');
        }

        const appId = nonEmpty(options['app-id']);
        if (appId === null) {
            throw new UsageError('--app-id is required.');
        }

        const apiKey =
            nonEmpty(options['api-key']) ?? nonEmpty(process.env.SHAKE_API_KEY);
        if (apiKey === null) {
            // No key means the app did not opt in (for example crash reporting is off), so this is not an error.
            console.log(
                `${LOG_PREFIX} no api key (--api-key or SHAKE_API_KEY), debug files are not uploaded.`
            );
            return 0;
        }

        const projectDir = path.resolve(options['project-dir'] ?? '.');
        const build =
            options.os === 'android'
                ? collectAndroid(options, projectDir)
                : collectIos(options, projectDir);

        const identity = {
            appId,
            versionName: nonEmpty(options['version-name']) ?? build.versionName,
            versionCode: nonEmpty(options['version-code']) ?? build.versionCode,
        };
        const missing = Object.entries({
            '--version-name': identity.versionName,
            '--version-code': identity.versionCode,
        })
            .filter(([, value]) => !value)
            .map(([flag]) => flag);
        if (missing.length > 0) {
            throw new UsageError(
                `could not read ${missing.join(', ')} from the build output, pass ${missing.length > 1 ? 'them' : 'it'}.`
            );
        }

        console.log(
            `${LOG_PREFIX} uploading ${build.entries.length} file(s) ` +
                `(version ${identity.versionName}, build ${identity.versionCode}, app ${identity.appId})`
        );
        const archive = zip(build.entries);
        const endpoint = `${options['endpoint-url'] ?? DEFAULT_ENDPOINT_URL}${ENDPOINT_PATH}`;
        await upload(endpoint, apiKey, options.os, identity, archive);
        console.log(`${LOG_PREFIX} debug files uploaded successfully.`);
        return 0;
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(`${LOG_PREFIX} ${error.message}`);
            return 64;
        }
        console.error(`${LOG_PREFIX} ${error.message}`);
        return 1;
    }
}

// Accepts `--name value` and `--name=value`.
function parseArguments(argv) {
    const options = {};
    for (let i = 0; i < argv.length; i++) {
        const argument = argv[i];
        if (argument === '-h') {
            options.help = true;
            continue;
        }
        if (!argument.startsWith('--')) {
            throw new UsageError(`Unexpected argument "${argument}".`);
        }

        const separator = argument.indexOf('=');
        const name = argument.slice(
            2,
            separator === -1 ? undefined : separator
        );
        if (FLAG_OPTIONS.has(name)) {
            options[name] = true;
        } else if (VALUE_OPTIONS.has(name)) {
            if (separator !== -1) {
                options[name] = argument.slice(separator + 1);
            } else if (i + 1 < argv.length) {
                options[name] = argv[++i];
            } else {
                throw new UsageError(`Option "--${name}" needs a value.`);
            }
        } else {
            throw new UsageError(`Unknown option "--${name}".`);
        }
    }
    return options;
}

function nonEmpty(value) {
    return typeof value === 'string' && value.trim() !== ''
        ? value.trim()
        : null;
}

// Every collect function returns { entries: [{ name, data }], versionName, versionCode }.

function collectAndroid(options, projectDir) {
    const appDir = path.join(projectDir, 'android', 'app');
    const sourcemapsDir = path.join(
        appDir,
        'build',
        'generated',
        'sourcemaps',
        'react'
    );

    const variant = options.variant ?? pickAndroidVariant(sourcemapsDir);
    const sourcemap =
        options.sourcemap ?? findSingleMap(path.join(sourcemapsDir, variant));

    const entries = [sourceMapEntry(sourcemap, options['bundle-name'])];

    const mappingFile =
        options.mapping ??
        path.join(
            appDir,
            'build',
            'outputs',
            'mapping',
            variant,
            'mapping.txt'
        );
    if (fs.existsSync(mappingFile)) {
        entries.push({
            name: 'mapping.txt',
            data: fs.readFileSync(mappingFile),
        });
    } else if (options.mapping) {
        throw new UploadError(`mapping file ${mappingFile} does not exist.`);
    }

    // The merged manifest of the variant is written by every build type (APK and AAB).
    return { entries, ...readManifestVersion(appDir, variant) };
}

// `android:versionName` and `android:versionCode` of <manifest> in the merged manifest of the variant.
function readManifestVersion(appDir, variant) {
    const manifests = path.join(
        appDir,
        'build',
        'intermediates',
        'merged_manifests',
        variant
    );
    for (const file of walk(manifests, 3)) {
        if (path.basename(file) !== 'AndroidManifest.xml') continue;
        const manifest = /<manifest\b[^>]*>/.exec(
            fs.readFileSync(file, 'utf8')
        )?.[0];
        const versionName = /android:versionName="([^"]*)"/.exec(manifest)?.[1];
        const versionCode = /android:versionCode="(\d+)"/.exec(manifest)?.[1];
        if (versionName && versionCode) return { versionName, versionCode };
    }
    return {};
}

function pickAndroidVariant(sourcemapsDir) {
    if (!fs.existsSync(sourcemapsDir)) {
        throw new UploadError(
            `no source maps in ${sourcemapsDir}. Build the release variant first or pass --sourcemap and --variant.`
        );
    }
    const variants = fs
        .readdirSync(sourcemapsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !/debug$/i.test(entry.name))
        .map((entry) => entry.name)
        .filter((name) =>
            listFiles(path.join(sourcemapsDir, name)).some((f) =>
                f.endsWith('.map')
            )
        );
    if (variants.length !== 1) {
        throw new UploadError(
            variants.length === 0
                ? `no release source map found in ${sourcemapsDir}. Build the release variant first or pass --variant.`
                : `more than one variant found (${variants.join(', ')}), pass --variant <name>.`
        );
    }
    return variants[0];
}

function collectIos(options, projectDir) {
    const iosDir = path.join(projectDir, 'ios');
    const iosBuildDir = path.join(iosDir, 'build');

    // ios/build only, next to the source map: build with `-archivePath build/App.xcarchive` from ios/. Anything else needs --archive.
    let archive = options.archive ?? null;
    // With --dsym and both version flags the archive is not needed, so an old one in ios/build is not picked up either.
    const identityGiven =
        options.dsym &&
        nonEmpty(options['version-name']) &&
        nonEmpty(options['version-code']);
    if (archive === null && !identityGiven) {
        try {
            archive = findSingle(
                [[iosBuildDir, 1]],
                isXcarchive,
                '.xcarchive',
                '--archive'
            );
        } catch (error) {
            // `run-ios` and `xcodebuild build` leave no archive. With --dsym the version comes from the flags instead.
            if (!(error instanceof UploadError) || !options.dsym) throw error;
        }
    }
    const properties = archive ? readArchiveProperties(archive) : {};

    // ios/build/sourcemaps is where the "Bundle React Native code and images" phase is told to write it. Only if it is
    // not there, search ios/build (older builds wrote it next to the products, which can leave several copies).
    const sourcemapsDir = path.join(iosBuildDir, 'sourcemaps');
    const sourcemap =
        options.sourcemap ??
        (listFiles(sourcemapsDir).some((name) => name.endsWith('.map'))
            ? findSingleMap(sourcemapsDir)
            : findSingle(
                  [[iosBuildDir, 8]],
                  (name) => name.endsWith('.jsbundle.map'),
                  'source map',
                  '--sourcemap',
                  true
              ));
    const entries = [sourceMapEntry(sourcemap, options['bundle-name'])];

    const dsymRoot = options.dsym ?? path.join(archive, 'dSYMs');
    // Without an archive the name of the app is unknown, so every dSYM in --dsym is uploaded. Pass one .dSYM to limit it.
    if (!fs.existsSync(dsymRoot)) {
        throw new UploadError(`dSYM folder ${dsymRoot} does not exist.`);
    }
    // The frameworks of an archive can be hundreds of megabytes. Native crashes of the app are resolved with its own dSYM.
    const appName = properties.applicationPath
        ? path.basename(properties.applicationPath)
        : null;
    let bundles = listDsymBundles(dsymRoot);
    if (!options['all-dsyms'] && appName) {
        const own = bundles.filter(
            (bundle) => path.basename(bundle) === `${appName}.dSYM`
        );
        if (own.length > 0) {
            bundles = own;
        } else {
            console.warn(
                `${LOG_PREFIX} ${appName}.dSYM not found, uploading every dSYM.`
            );
        }
    }
    if (bundles.length === 0) {
        throw new UploadError(`no .dSYM bundles in ${dsymRoot}.`);
    }
    for (const bundle of bundles) {
        const base = path.dirname(bundle);
        for (const file of [...walk(bundle, 32)].sort()) {
            entries.push({
                name: path.relative(base, file).split(path.sep).join('/'),
                data: fs.readFileSync(file),
            });
        }
    }

    return {
        entries,
        versionName: properties.versionName,
        versionCode: properties.versionCode,
    };
}

function isXcarchive(name) {
    return name.endsWith('.xcarchive');
}

// `Info.plist` of an archive: ApplicationProperties holds the bundle id and the version of the app.
function readArchiveProperties(archive) {
    const plist = path.join(archive, 'Info.plist');
    if (!fs.existsSync(plist)) {
        throw new UploadError(
            `${archive} is not an .xcarchive (no Info.plist).`
        );
    }
    try {
        // -extract, not -convert: the plist has a CreationDate (a date), which cannot be converted to JSON as a whole.
        const json = execFileSync(
            'plutil',
            ['-extract', 'ApplicationProperties', 'json', '-o', '-', plist],
            {
                encoding: 'utf8',
            }
        );
        const application = JSON.parse(json) ?? {};
        return {
            versionName: application.CFBundleShortVersionString,
            versionCode: application.CFBundleVersion,
            applicationPath: application.ApplicationPath,
        };
    } catch {
        // plutil exists only on macOS, which is where an iOS archive is made. The values can be passed as flags.
        return {};
    }
}

function listDsymBundles(root) {
    if (root.endsWith('.dSYM')) return [root];
    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.endsWith('.dSYM'))
        .map((entry) => path.join(root, entry.name))
        .sort();
}

function sourceMapEntry(sourcemap, bundleName) {
    if (!fs.existsSync(sourcemap)) {
        throw new UploadError(`source map ${sourcemap} does not exist.`);
    }
    // The backend finds the map by the bundle name that crash frames carry, which is the file name without ".map".
    const name = bundleName ? `${bundleName}.map` : path.basename(sourcemap);
    if (!name.endsWith('.map')) {
        throw new UploadError(
            `${sourcemap} is not a source map (a .map file is expected).`
        );
    }
    return { name, data: fs.readFileSync(sourcemap) };
}

function findSingleMap(dir) {
    const maps = listFiles(dir).filter((file) => file.endsWith('.map'));
    if (maps.length !== 1) {
        throw new UploadError(
            maps.length === 0
                ? `no source map in ${dir}. Build the release variant first or pass --sourcemap.`
                : `more than one source map in ${dir}, pass --sourcemap <file>.`
        );
    }
    return path.join(dir, maps[0]);
}

function listFiles(dir) {
    return fs.existsSync(dir)
        ? fs
              .readdirSync(dir, { withFileTypes: true })
              .filter((e) => e.isFile())
              .map((e) => e.name)
        : [];
}

// Files (or, for an .xcarchive, directories) below `root` whose name matches.
function findSingle(roots, matches, what, flag, filesOnly = false) {
    const found = new Set();
    const visit = (dir, level, depth) => {
        if (level > depth || !fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (
                matches(entry.name) &&
                (filesOnly ? entry.isFile() : entry.isDirectory())
            ) {
                found.add(full);
            } else if (
                entry.isDirectory() &&
                !SKIPPED_DIRECTORIES.has(entry.name)
            ) {
                visit(full, level + 1, depth);
            }
        }
    };
    for (const [root, depth] of roots) {
        visit(root, 0, depth);
    }

    if (found.size !== 1) {
        throw new UploadError(
            found.size === 0
                ? `no ${what} found in ${roots.map(([root]) => root).join(', ')}, pass ${flag} <path>.`
                : `more than one ${what} found (${[...found].join(', ')}), pass ${flag} <path>.`
        );
    }
    return [...found][0];
}

// Large Xcode folders that never hold what is looked for.
const SKIPPED_DIRECTORIES = new Set([
    'Index.noindex',
    'ModuleCache.noindex',
    'CompilationCache.noindex',
    'SourcePackages',
]);

function* walk(dir, depth) {
    if (depth < 0 || !fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            yield* walk(full, depth - 1);
        } else if (entry.isFile()) {
            yield full;
        }
    }
}

async function upload(endpoint, apiKey, os, identity, archive) {
    const form = new FormData();
    form.append('app_version_name', identity.versionName);
    form.append('app_version_code', identity.versionCode);
    form.append(
        'file',
        new Blob([archive], { type: 'application/zip' }),
        'debug-files.zip'
    );

    let response;
    try {
        response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'X-API-KEY': apiKey,
                'X-OS': os === 'android' ? 'Android' : 'iOS',
                'X-PLATFORM': PLATFORM,
                'X-APP-ID': identity.appId,
            },
            body: form,
        });
    } catch (error) {
        throw new UploadError(
            `debug files not uploaded: ${error.cause?.message ?? error.message}`
        );
    }

    if (response.status !== 200) {
        const body = (await response.text()).slice(0, 300);
        throw new UploadError(
            `debug files not uploaded. Status: ${response.status}. ${body}`.trim()
        );
    }
}

// Minimal zip writer (deflate, no zip64), so the command needs no dependencies and no zip tool.
function zip(entries) {
    const parts = [];
    const central = [];
    let offset = 0;
    const dosDate = (1 << 5) | 1; // 1980-01-01, keeps the archive reproducible

    for (const { name, data } of entries) {
        const nameBytes = Buffer.from(name, 'utf8');
        const compressed = zlib.deflateRawSync(data);
        const crc = crc32(data);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0x0800, 6); // UTF-8 names
        local.writeUInt16LE(8, 8);
        local.writeUInt16LE(dosDate, 12);
        local.writeUInt32LE(crc, 14);
        local.writeUInt32LE(compressed.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(nameBytes.length, 26);
        parts.push(local, nameBytes, compressed);

        const header = Buffer.alloc(46);
        header.writeUInt32LE(0x02014b50, 0);
        header.writeUInt16LE(20, 4);
        header.writeUInt16LE(20, 6);
        header.writeUInt16LE(0x0800, 8);
        header.writeUInt16LE(8, 10);
        header.writeUInt16LE(dosDate, 14);
        header.writeUInt32LE(crc, 16);
        header.writeUInt32LE(compressed.length, 20);
        header.writeUInt32LE(data.length, 24);
        header.writeUInt16LE(nameBytes.length, 28);
        header.writeUInt32LE(offset, 42);
        central.push(header, nameBytes);

        offset += local.length + nameBytes.length + compressed.length;
    }

    const centralBytes = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralBytes.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...parts, centralBytes, end]);
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return c >>> 0;
});

function crc32(data) {
    let crc = 0xffffffff;
    for (const byte of data) {
        crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
});
