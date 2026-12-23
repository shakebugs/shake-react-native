#!/usr/bin/env node
'use strict';

// Uploads debug files to Shake by hand, so crash reports of the app can be symbolicated. It uploads what you give it,
// it does not look for files or read versions from your build.
//
//   npx shake-upload-symbols --os android --app-id com.example.app --version-name 1.2.0 --version-code 4 \
//       --sourcemap path/to/index.android.bundle.map --mapping path/to/mapping.txt
//   npx shake-upload-symbols --os ios --app-id com.example.app --version-name 1.2.0 --version-code 4 \
//       --sourcemap path/to/main.jsbundle.map --dsym path/to/MyApp.app.dSYM
//
// Release builds can upload these files themselves: see scripts/upload-debug-files-android.gradle and
// scripts/upload-debug-files-ios.sh, which run this command with the values of the build.

/* eslint-disable no-bitwise -- zip and crc32 are bit operations */
const { Buffer } = require('node:buffer');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const LOG_PREFIX = 'SHAKE_SCRIPT:';
const ENDPOINT_PATH = '/api/2.0/crash_reporting/app_debug_file';
const DEFAULT_ENDPOINT_URL = 'https://api.shakebugs.com';
const PLATFORM = 'ReactNative';

const USAGE = `
Uploads the JavaScript source map and the native debug files of a build to Shake.

Usage: npx shake-upload-symbols --os <android|ios> --app-id <id> --version-name <name> --version-code <code> [files]

  --os <android|ios>        Platform of the build. Required.
  --app-id <id>             Application id (Android) or bundle identifier (iOS). Required.
  --version-name <name>     Version name of the build. Required.
  --version-code <code>     Version code (Android) or build number (iOS) of the build. Required.
  --api-key <key>           Api key of the React Native app for that platform. Defaults to the SHAKE_API_KEY
                            environment variable. Without a key nothing is uploaded.
  --endpoint-url <url>      Default: ${DEFAULT_ENDPOINT_URL}.
  -h, --help                Shows this help.

Files (pass at least one):
  --sourcemap <file>        Source map of the JavaScript bundle.
  --mapping <file>          Android: R8 mapping.txt.
  --dsym <path>             iOS: a folder with .dSYM bundles, or one .dSYM. Every dSYM in the folder is uploaded.

The upload is opt-in. Apps that turn crash reporting off with Shake.setCrashReportingEnabled(false) should not run it.
`;

const VALUE_OPTIONS = new Set([
    'os',
    'api-key',
    'app-id',
    'version-name',
    'version-code',
    'sourcemap',
    'endpoint-url',
    'mapping',
    'dsym',
]);
const FLAG_OPTIONS = new Set(['help']);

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

        const identity = {
            appId,
            versionName: nonEmpty(options['version-name']),
            versionCode: nonEmpty(options['version-code']),
        };
        const missing = [
            ['--version-name', identity.versionName],
            ['--version-code', identity.versionCode],
        ]
            .filter(([, value]) => value === null)
            .map(([flag]) => flag);
        if (missing.length > 0) {
            throw new UsageError(`${missing.join(' and ')} required.`);
        }

        const entries = collectFiles(options);
        console.log(
            `${LOG_PREFIX} uploading ${entries.length} file(s) ` +
                `(version ${identity.versionName}, build ${identity.versionCode}, app ${identity.appId})`
        );
        const archive = zip(entries);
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

// The files of the archive: [{ name, data }].
function collectFiles(options) {
    if (options.mapping && options.os !== 'android') {
        throw new UsageError('--mapping is for Android only.');
    }
    if (options.dsym && options.os !== 'ios') {
        throw new UsageError('--dsym is for iOS only.');
    }

    const entries = [];
    if (options.sourcemap) {
        entries.push(sourceMapEntry(options.sourcemap));
    }
    if (options.mapping) {
        if (!fs.existsSync(options.mapping)) {
            throw new UploadError(
                `mapping file ${options.mapping} does not exist.`
            );
        }
        entries.push({
            name: 'mapping.txt',
            data: fs.readFileSync(options.mapping),
        });
    }
    if (options.dsym) {
        entries.push(...dsymEntries(options.dsym));
    }
    if (entries.length === 0) {
        throw new UsageError(
            `nothing to upload, pass ${options.os === 'android' ? '--sourcemap and --mapping' : '--sourcemap and --dsym'}.`
        );
    }
    return entries;
}

// Every file of every .dSYM bundle, keeping the `Name.dSYM/...` layout.
function dsymEntries(root) {
    if (!fs.existsSync(root)) {
        throw new UploadError(`dSYM path ${root} does not exist.`);
    }
    const bundles = root.endsWith('.dSYM')
        ? [root]
        : fs
              .readdirSync(root, { withFileTypes: true })
              .filter(
                  (entry) => entry.isDirectory() && entry.name.endsWith('.dSYM')
              )
              .map((entry) => path.join(root, entry.name))
              .sort();
    if (bundles.length === 0) {
        throw new UploadError(`no .dSYM bundles in ${root}.`);
    }
    const entries = [];
    for (const bundle of bundles) {
        const base = path.dirname(bundle);
        for (const file of [...walk(bundle, 32)].sort()) {
            entries.push({
                name: path.relative(base, file).split(path.sep).join('/'),
                data: fs.readFileSync(file),
            });
        }
    }
    return entries;
}

function sourceMapEntry(sourcemap) {
    if (!fs.existsSync(sourcemap)) {
        throw new UploadError(`source map ${sourcemap} does not exist.`);
    }
    // The backend matches the map by the app, the version name and the version code, so the file name is kept as it is.
    const name = path.basename(sourcemap);
    if (!name.endsWith('.map')) {
        throw new UploadError(
            `${sourcemap} is not a source map (a .map file is expected).`
        );
    }
    return { name, data: fs.readFileSync(sourcemap) };
}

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
