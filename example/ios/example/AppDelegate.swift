import UIKit
import FirebaseCore
import UserNotifications

// Shake notification APIs are accessed through the Objective-C `ShakeNotificationBridge`
// shim (exposed via the bridging header) because the SDK's `SHKShake` class is
// `NS_SWIFT_NAME(Shake)`, which collides with the `Shake` module name and is therefore
// not directly referenceable from Swift.

@main
class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
  // The window is owned by SceneDelegate, but some SDKs still read
  // `UIApplication.shared.delegate.window` and crash if it's not implemented.
  var window: UIWindow? {
    get {
      UIApplication.shared.connectedScenes
        .compactMap { ($0 as? UIWindowScene)?.delegate as? UIWindowSceneDelegate }
        .compactMap { $0.window ?? nil }
        .first
    }
    set {}
  }

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    UNUserNotificationCenter.current().delegate = self
    application.registerForRemoteNotifications()
    FirebaseApp.configure()

    return true
  }

  func application(
    _ application: UIApplication,
    didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
  ) {
    ShakeNotificationBridge.didRegisterForRemoteNotifications(withDeviceToken: deviceToken)
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    if ShakeNotificationBridge.isShakeNotification(response.notification) {
      ShakeNotificationBridge.report(
        center,
        didReceive: response,
        withCompletionHandler: completionHandler
      )
      return
    }

    completionHandler()
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    if ShakeNotificationBridge.isShakeNotification(notification) {
      ShakeNotificationBridge.report(
        center,
        willPresent: notification,
        withCompletionHandler: completionHandler
      )
      return
    }

    completionHandler([.alert, .sound])
  }
}
