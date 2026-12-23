import { buildExternalCrash } from '../utils/ExternalCrashBuilder';

const DUPLICATE_WINDOW_MS = 1000;

/**
 * Responsible for reporting crashes of the JavaScript runtime to the native SDK.
 *
 * A fatal error is reported before React Native's own handler runs. In a release build that
 * handler terminates the app, so the native SDK is told to store the report for the next start
 * instead of sending it. The previous handler is always called afterwards, an error is never
 * swallowed.
 */
class CrashTracker {
  shake: any;
  installed: boolean = false;
  reporting: boolean = false;
  lastReported: unknown = null;
  lastReportedAt: number = 0;

  constructor(shake: any) {
    this.shake = shake;
  }

  /**
   * Starts reporting fatal errors. Native decides whether crash reporting is enabled.
   * Safe to call more than once.
   */
  install = () => {
    if (this.installed) {
      return;
    }

    this.installed = true;

    this._hookGlobalErrorHandler();
    this._hookExceptionsManager();
  };

  /**
   * Reports an error that was handled, it never prompts for a description.
   *
   * @param error caught error
   * @param clusterId groups crashes on the dashboard
   */
  reportNonFatal = (error: unknown, clusterId: string | null = null) => {
    this._report(error, false, clusterId);
  };

  /**
   * Event handlers, timers and every other error that goes through ErrorUtils.
   */
  _hookGlobalErrorHandler = () => {
    const errorUtils = (global as any).ErrorUtils;

    if (
      !errorUtils ||
      typeof errorUtils.getGlobalHandler !== 'function' ||
      typeof errorUtils.setGlobalHandler !== 'function'
    ) {
      return;
    }

    const previous = errorUtils.getGlobalHandler();

    // Without a handler to pass the error on to, hooking would swallow it.
    if (typeof previous !== 'function') {
      return;
    }

    errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
      if (isFatal) {
        this._report(error, true, null);
      }

      previous(error, isFatal);
    });
  };

  /**
   * React render errors do not go through ErrorUtils, React Native hands them to its exceptions
   * manager directly. This is an internal module, if it ever moves the hook is skipped and the
   * native crash handler still reports the crash.
   */
  _hookExceptionsManager = () => {
    try {
      const exceptionsModule = require('react-native/Libraries/Core/ExceptionsManager');
      const manager = exceptionsModule?.default ?? exceptionsModule;
      const original = manager?.handleException;

      if (typeof original !== 'function') {
        return;
      }

      manager.handleException = (error: unknown, isFatal: boolean) => {
        if (isFatal) {
          this._report(error, true, null);
        }

        return original.call(manager, error, isFatal);
      };
    } catch {
      // Not available in this React Native version.
    }
  };

  _report = (error: unknown, fatal: boolean, clusterId: string | null) => {
    // The same error reaches both hooks on its way to the native crash.
    if (this.reporting || (fatal && this._isDuplicate(error))) {
      return;
    }

    this.reporting = true;

    try {
      if (fatal) {
        this.lastReported = error;
        this.lastReportedAt = Date.now();
      }

      // Only a release build is terminated by a fatal error, a development build shows a red box.
      this.shake.handleExternalCrash(
        buildExternalCrash(error, fatal, clusterId, !__DEV__)
      );
    } catch {
      // Reporting must never throw, it runs while an error is being handled.
    } finally {
      this.reporting = false;
    }
  };

  _isDuplicate = (error: unknown): boolean => {
    return (
      error === this.lastReported &&
      Date.now() - this.lastReportedAt < DUPLICATE_WINDOW_MS
    );
  };
}

export default CrashTracker;
