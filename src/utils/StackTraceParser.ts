import type { ExternalCrashFrame } from '../models/ExternalCrash';

// Hermes: "    at name (address at file:1:2)", "    at name (file:1:2)", "    at file:1:2"
const HERMES_FRAME =
    /^\s*at\s+(?:(.+?)\s+\()?(address at\s+)?(.+?):(\d+):(\d+)\)?\s*$/;

// JavaScriptCore: "name@file:1:2", "@file:1:2"
const JSC_FRAME = /^\s*(.*?)@(.+?):(\d+)(?::(\d+))?\s*$/;

const LIBRARY_FILE =
    /node_modules[\\/]|[\\/]react-native[\\/]|InternalBytecode/;

const ANONYMOUS_METHOD = '<anonymous>';

// What Metro appends to the bundle url: "//&platform=android&dev=true..." or "?platform=android...".
const BUNDLE_URL_PARAMS = /(?:\/\/&|[?#]).*$/;

// The folders in front of a bundle, "/.../Application/<uuid>/Shake.app/main.jsbundle"
// for one shipped with the app, "/.../Application/<uuid>/Library/.../main.jsbundle" for a downloaded one.
const BUNDLE_FOLDERS = /^.*[\\/]/;

/**
 * Parses the stack of a JavaScript error into frames.
 *
 * Frames without a location, native ones, are left out. A release bundle is a single line,
 * so the column carries the position and is kept in the line: "1:284512".
 *
 * Lines are 1-based and columns 0-based, what source map libraries expect. A Hermes bytecode
 * frame ("address at") already holds a 0-based virtual offset, every other frame holds a
 * 1-based column and is moved by one.
 *
 * The dev server url of a frame is cut down to the bundle, "http://localhost:8081/index.bundle".
 * Its parameters are the same long string in every frame and differ between builds and devices.
 *
 * A local path is cut down to the bundle name, "main.jsbundle", whether the bundle was shipped
 * inside the ".app" or downloaded over the air. The folders in front of it change with every
 * install and device, and only the bundle name is needed to find its source map.
 *
 * @param stack error.stack
 * @returns parsed frames, empty when the stack is missing or in an unknown format
 */
export function parseStackTrace(
    stack: string | null | undefined
): ExternalCrashFrame[] {
    if (!stack) {
        return [];
    }

    const frames: ExternalCrashFrame[] = [];

    for (const line of stack.split('\n')) {
        const frame = parseLine(line);

        if (frame) {
            frames.push(frame);
        }
    }

    return frames;
}

function parseLine(line: string): ExternalCrashFrame | null {
    const hermes = HERMES_FRAME.exec(line);

    if (hermes) {
        const isBytecode = hermes[2] !== undefined;

        return createFrame(
            hermes[1],
            hermes[3],
            hermes[4],
            isBytecode ? hermes[5] : zeroBasedColumn(hermes[5])
        );
    }

    const jsc = JSC_FRAME.exec(line);

    if (jsc) {
        return createFrame(jsc[1], jsc[2], jsc[3], zeroBasedColumn(jsc[4]));
    }

    return null;
}

function zeroBasedColumn(column: string | undefined): string | undefined {
    return column === undefined
        ? undefined
        : String(Math.max(Number(column) - 1, 0));
}

function createFrame(
    method: string | undefined,
    file: string | undefined,
    line: string | undefined,
    column: string | undefined
): ExternalCrashFrame {
    const filePath = file ?? '';

    return {
        file: normalizeFile(filePath),
        line: column === undefined ? (line ?? '') : `${line}:${column}`,
        method: method ? method : ANONYMOUS_METHOD,
        isApplication: !LIBRARY_FILE.test(filePath),
    };
}

function normalizeFile(file: string): string {
    return /^https?:\/\//.test(file)
        ? file.replace(BUNDLE_URL_PARAMS, '')
        : file.replace(BUNDLE_FOLDERS, '');
}
