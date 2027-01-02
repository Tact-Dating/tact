import ExpoModulesCore
import StoreKit

/// Buys things in the App Store. Apple keeps every purchase as unfinished until `finish`, and
/// gives it again whenever the app asks. So none is lost, whatever happens in between.
public final class TactStoreModule: Module {
  private var listening: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("TactStore")

    Events("onPurchase")

    // Purchases that end later or elsewhere, such as after the bank said yes.
    OnStartObserving("onPurchase") {
      self.listening?.cancel()
      self.listening = Task { [weak self] in
        for await result in StoreKit.Transaction.updates {
          self?.sendEvent(
            "onPurchase",
            ["id": String(result.unsafePayloadValue.id), "signed": result.jwsRepresentation])
        }
      }
    }

    OnStopObserving("onPurchase") {
      self.listening?.cancel()
      self.listening = nil
    }

    OnDestroy {
      self.listening?.cancel()
    }

    /// Leaves out what the store doesn't sell here.
    AsyncFunction("prices") { (ids: [String]) async throws -> [Price] in
      try await StoreKit.Product.products(for: ids).map { product in
        var price = Price()
        price.id = product.id
        price.price = product.displayPrice
        return price
      }
    }

    /// `account` stays with the purchase, and says whose it is.
    AsyncFunction("buy") { (id: String, account: String) async throws -> Outcome in
      guard let product = try await StoreKit.Product.products(for: [id]).first,
        let token = UUID(uuidString: account)
      else {
        throw NotSold()
      }
      let window = await MainActor.run {
        self.appContext?.utilities?.currentViewController()?.view.window?.windowScene
      }
      let options: Set<StoreKit.Product.PurchaseOption> = [.appAccountToken(token)]
      let result: StoreKit.Product.PurchaseResult
      if #available(iOS 17.0, *), let window {
        result = try await product.purchase(confirmIn: window, options: options)
      } else {
        result = try await product.purchase(options: options)
      }

      var outcome = Outcome()
      switch result {
      case .success(let transaction):
        outcome.state = "bought"
        outcome.purchase = Purchase(transaction)
      case .pending:
        outcome.state = "pending"
      case .userCancelled:
        outcome.state = "cancelled"
      @unknown default:
        outcome.state = "pending"
      }
      return outcome
    }

    AsyncFunction("unfinished") { () async -> [Purchase] in
      var purchases: [Purchase] = []
      for await result in StoreKit.Transaction.unfinished {
        purchases.append(Purchase(result))
      }
      return purchases
    }

    AsyncFunction("finish") { (id: String) async in
      for await result in StoreKit.Transaction.unfinished
      where String(result.unsafePayloadValue.id) == id {
        await result.unsafePayloadValue.finish()
      }
    }
  }
}

internal struct Price: Record, @unchecked Sendable {
  @Field var id: String = ""
  /// As the store writes it, in the person's own currency.
  @Field var price: String = ""
}

/// The server checks the signature, so the phone doesn't have to.
internal struct Purchase: Record, @unchecked Sendable {
  @Field var id: String = ""
  @Field var signed: String = ""

  init() {}

  init(_ result: VerificationResult<StoreKit.Transaction>) {
    id = String(result.unsafePayloadValue.id)
    signed = result.jwsRepresentation
  }
}

internal struct Outcome: Record, @unchecked Sendable {
  @Field var state: String = ""
  @Field var purchase: Purchase?
}

internal final class NotSold: Exception, @unchecked Sendable {
  override var reason: String {
    "The App Store doesn't sell this"
  }
}
