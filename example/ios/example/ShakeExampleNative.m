#import <React/RCTBridgeModule.h>

/// Test hooks of the example app: crashes and freezes that happen in native code, outside the
/// JavaScript code, so the crash reporting and app hang detection of the iOS SDK can be tried.
@interface ShakeExampleNative : NSObject <RCTBridgeModule>
@end

@implementation ShakeExampleNative

RCT_EXPORT_MODULE();

/// Blocks the main thread, reported as an app hang once it is longer than the threshold.
RCT_EXPORT_METHOD(blockMainThread:(double)seconds) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSThread sleepForTimeInterval:seconds];
  });
}

/// Raises an NSException on the main thread. Dispatched rather than raised here, so React Native
/// does not catch it as an error of this module call.
RCT_EXPORT_METHOD(crashOnMainThread) {
  dispatch_async(dispatch_get_main_queue(), ^{
    [NSException raise:NSInternalInconsistencyException
                format:@"Native crash on the main thread of the React Native example app"];
  });
}

/// Raises an NSException on a background queue.
RCT_EXPORT_METHOD(crashOnBackgroundThread) {
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_DEFAULT, 0), ^{
    [NSException raise:NSInternalInconsistencyException
                format:@"Native crash on a background thread of the React Native example app"];
  });
}

/// Crashes with a signal instead of an exception: a write to an invalid address (EXC_BAD_ACCESS).
/// iOS only, the Android SDK does not report crashes of C or C++ code.
RCT_EXPORT_METHOD(crashWithSignal) {
  dispatch_async(dispatch_get_main_queue(), ^{
    volatile int *pointer = (int *)0x1;
    *pointer = 0;
  });
}

@end
