import type { ExternalCrash } from '../models/ExternalCrash';
import { parseStackTrace } from './StackTraceParser';

// JavaScript runs on its own thread, not on the main thread of the app.
const JAVASCRIPT_THREAD_NAME = 'JavaScript';

/**
 * Builds the crash the native SDK expects out of whatever was thrown.
 * Anything can be thrown in JavaScript, a string or a plain object for example.
 *
 * @param error thrown value
 * @param fatal true for an uncaught error, false for one that was handled
 * @param clusterId groups crashes on the dashboard
 * @param processWillTerminate true when the app dies right after this crash, only used for fatal
 */
export function buildExternalCrash(
  error: unknown,
  fatal: boolean,
  clusterId: string | null,
  processWillTerminate: boolean
): ExternalCrash {
  const details = describe(error);

  return {
    type: details.type,
    message: details.message,
    frames: parseStackTrace(details.stack),
    rawStackTrace: details.stack,
    fatal,
    clusterId,
    processWillTerminate: fatal && processWillTerminate,
    threadName: JAVASCRIPT_THREAD_NAME,
  };
}

function describe(error: unknown): {
  type: string;
  message: string;
  stack: string | null;
} {
  if (error !== null && typeof error === 'object') {
    const candidate = error as {
      name?: unknown;
      message?: unknown;
      stack?: unknown;
    };

    return {
      type:
        typeof candidate.name === 'string' && candidate.name.length > 0
          ? candidate.name
          : 'Error',
      message:
        typeof candidate.message === 'string'
          ? candidate.message
          : safeToString(error),
      stack: typeof candidate.stack === 'string' ? candidate.stack : null,
    };
  }

  return { type: 'Error', message: safeToString(error), stack: null };
}

function safeToString(value: unknown): string {
  try {
    return String(value);
  } catch {
    return '[unprintable value]';
  }
}
