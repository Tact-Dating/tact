package dating.tact.store

import android.content.Context
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClient.ProductType
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

private class NotSold : CodedException("Google Play doesn't sell this", null)

private class AlreadyBuying : CodedException("Something else is being bought", null)

private class StoreProblem(result: BillingResult) :
  CodedException("Google Play says ${result.responseCode}: ${result.debugMessage}", null)

/**
 * Buys things in Google Play. Google keeps every purchase until `finish`, and gives it again
 * whenever the app asks. So none is lost, whatever happens in between.
 */
class TactStoreModule : Module() {
  private val connecting = Mutex()
  private var client: BillingClient? = null

  /** What `buy` waits for while Google's sheet is open. */
  @Volatile private var buying: Buying? = null

  private class Buying(val id: String) {
    val outcome = CompletableDeferred<Map<String, Any>>()
  }

  override fun definition() = ModuleDefinition {
    Name("TactStore")

    // Purchases that end later or elsewhere, such as after someone paid in cash.
    Events("onPurchase")

    OnDestroy {
      client?.endConnection()
      client = null
    }

    // Leaves out what the store doesn't sell here.
    AsyncFunction("prices") Coroutine { ids: List<String> ->
      find(ids).mapNotNull { product ->
        product.oneTimePurchaseOfferDetails?.let {
          mapOf("id" to product.productId, "price" to it.formattedPrice)
        }
      }
    }

    // `account` stays with the purchase, and says whose it is.
    AsyncFunction("buy") Coroutine { id: String, account: String -> buy(id, account) }

    AsyncFunction("unfinished") Coroutine { -> unfinished().map(::describe) }

    AsyncFunction("finish") Coroutine { id: String -> finish(id) }
  }

  private suspend fun buy(id: String, account: String): Map<String, Any> {
    val store = connect()
    val product = find(listOf(id)).firstOrNull() ?: throw NotSold()
    val offer = product.oneTimePurchaseOfferDetails ?: throw NotSold()
    val item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product)
    offer.offerToken?.takeIf { it.isNotEmpty() }?.let { item.setOfferToken(it) }
    val flow =
      BillingFlowParams.newBuilder()
        .setProductDetailsParamsList(listOf(item.build()))
        .setObfuscatedAccountId(account)
        .build()

    val mine = Buying(id)
    return withContext(Dispatchers.Main) {
      if (buying != null) throw AlreadyBuying()
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      buying = mine
      try {
        val opened = store.launchBillingFlow(activity, flow)
        // Otherwise the listener hears how it ends.
        if (opened.responseCode != BillingResponseCode.OK) end(mine, opened)
        mine.outcome.await()
      } catch (problem: OwnedAlready) {
        // Paid before, but the server never heard of it. So it counts now, without paying again.
        val owned = unfinished().find { id in it.products } ?: throw StoreProblem(problem.result)
        mapOf("state" to "bought", "purchase" to describe(owned))
      } finally {
        buying = null
      }
    }
  }

  private class OwnedAlready(val result: BillingResult) : Exception()

  private fun end(buying: Buying, result: BillingResult) {
    when (result.responseCode) {
      BillingResponseCode.USER_CANCELED -> buying.outcome.complete(mapOf("state" to "cancelled"))
      BillingResponseCode.ITEM_ALREADY_OWNED ->
        buying.outcome.completeExceptionally(OwnedAlready(result))
      else -> buying.outcome.completeExceptionally(StoreProblem(result))
    }
  }

  private val listener = PurchasesUpdatedListener { result, purchases ->
    val waiting = buying
    if (result.responseCode != BillingResponseCode.OK) {
      if (waiting != null) end(waiting, result)
      return@PurchasesUpdatedListener
    }
    for (purchase in purchases.orEmpty()) {
      val isPaid = purchase.purchaseState == Purchase.PurchaseState.PURCHASED
      val outcome =
        if (isPaid) mapOf("state" to "bought", "purchase" to describe(purchase))
        else mapOf("state" to "pending")
      val isHeard =
        waiting != null && waiting.id in purchase.products && waiting.outcome.complete(outcome)
      if (!isHeard && isPaid) sendEvent("onPurchase", describe(purchase))
    }
  }

  private fun describe(purchase: Purchase) = mapOf("id" to purchase.purchaseToken)

  private suspend fun find(ids: List<String>): List<ProductDetails> {
    val products =
      ids.map {
        QueryProductDetailsParams.Product.newBuilder()
          .setProductId(it)
          .setProductType(ProductType.INAPP)
          .build()
      }
    val answer = CompletableDeferred<List<ProductDetails>>()
    connect().queryProductDetailsAsync(
      QueryProductDetailsParams.newBuilder().setProductList(products).build()
    ) { result, found ->
      if (result.responseCode == BillingResponseCode.OK) answer.complete(found.productDetailsList)
      else answer.completeExceptionally(StoreProblem(result))
    }
    return answer.await()
  }

  /** What is paid for and not finished. Google also keeps what someone still has to pay. */
  private suspend fun unfinished(): List<Purchase> {
    val answer = CompletableDeferred<List<Purchase>>()
    connect().queryPurchasesAsync(
      QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build()
    ) { result, purchases ->
      if (result.responseCode == BillingResponseCode.OK) {
        answer.complete(purchases.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED })
      } else {
        answer.completeExceptionally(StoreProblem(result))
      }
    }
    return answer.await()
  }

  private suspend fun finish(id: String) {
    val answer = CompletableDeferred<Unit>()
    connect().consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(id).build()) { result, _ ->
      when (result.responseCode) {
        // Not owned any more means that our server was first.
        BillingResponseCode.OK, BillingResponseCode.ITEM_NOT_OWNED -> answer.complete(Unit)
        else -> answer.completeExceptionally(StoreProblem(result))
      }
    }
    answer.await()
  }

  /** The first call connects. Later the library does it by itself. */
  private suspend fun connect(): BillingClient =
    connecting.withLock {
      client?.let {
        return@withLock it
      }
      val context: Context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val made =
        BillingClient.newBuilder(context)
          .setListener(listener)
          .enablePendingPurchases(
            PendingPurchasesParams.newBuilder().enableOneTimeProducts().build()
          )
          .enableAutoServiceReconnection()
          .build()
      val answer = CompletableDeferred<BillingResult?>()
      made.startConnection(
        object : BillingClientStateListener {
          override fun onBillingSetupFinished(result: BillingResult) {
            answer.complete(result)
          }

          override fun onBillingServiceDisconnected() {
            answer.complete(null)
          }
        }
      )
      val result = answer.await()
      if (result?.responseCode != BillingResponseCode.OK) {
        made.endConnection()
        throw if (result == null) Exceptions.AppContextLost() else StoreProblem(result)
      }
      client = made
      made
    }
}
