import ExpoModulesCore
import UIKit

/// Leaves the app out of screenshots and recordings, and tells when either happens.
public final class ScreenGuardModule: Module {
  private var hidden = false
  private var canvas: BlankInPictures?
  private var recorded = false

  public func definition() -> ModuleDefinition {
    Name("ScreenGuard")

    Events("onRecording", "onScreenshot")

    OnCreate {
      let center = NotificationCenter.default
      center.addObserver(
        self, selector: #selector(self.look),
        name: UIScreen.capturedDidChangeNotification, object: nil)
      center.addObserver(
        self, selector: #selector(self.look),
        name: UIApplication.didBecomeActiveNotification, object: nil)
      center.addObserver(
        self, selector: #selector(self.tookScreenshot),
        name: UIApplication.userDidTakeScreenshotNotification, object: nil)
    }

    OnDestroy {
      NotificationCenter.default.removeObserver(self)
      let canvas = self.canvas
      self.canvas = nil
      DispatchQueue.main.async { canvas?.undo() }
    }

    AsyncFunction("hide") { (hide: Bool) in
      self.hidden = hide
      self.look()
    }.runOnQueue(.main)

    AsyncFunction("isRecorded") { () -> Bool in
      self.look()
      return self.recorded
    }.runOnQueue(.main)
  }

  /// Also runs whenever the app comes back, because there may have been no window before.
  @objc
  private func look() {
    let window = SceneGeometry.keyWindow()
    if !hidden {
      canvas?.undo()
      canvas = nil
    } else if let window, canvas?.window !== window, let next = BlankInPictures(window) {
      canvas?.undo()
      canvas = next
    }

    let now = window?.windowScene?.screen.isCaptured ?? false
    if now != recorded {
      recorded = now
      sendEvent("onRecording", ["recorded": now])
    }
  }

  @objc
  private func tookScreenshot() {
    sendEvent("onScreenshot")
  }
}

/// Apple has no official way to keep an app out of screenshots. It does leave out what someone
/// types into a password field, so the whole window goes into the layer of such a field. If a new
/// iOS builds these fields in another way, nothing is moved and pictures show the app again.
private final class BlankInPictures {
  private let field = UITextField()
  private let parent: CALayer
  private(set) weak var window: UIWindow?

  /// Null when the window isn't on the screen yet, or when the field is built in another way.
  init?(_ window: UIWindow) {
    guard let parent = window.layer.superlayer else { return nil }
    self.parent = parent
    self.window = window

    field.isSecureTextEntry = true
    field.isUserInteractionEnabled = false
    field.backgroundColor = .clear
    field.frame = window.bounds
    parent.addSublayer(field.layer)
    guard let secret = field.layer.sublayers?.first else {
      field.layer.removeFromSuperlayer()
      return nil
    }
    window.layer.removeFromSuperlayer()
    secret.addSublayer(window.layer)
  }

  func undo() {
    if let window {
      window.layer.removeFromSuperlayer()
      parent.addSublayer(window.layer)
    }
    field.layer.removeFromSuperlayer()
  }
}
