import * as Cloudflare from "@alchemy.run/cloudflare"
import { APP_RETURN_URL, TactRpcs } from "@tact/api"
import { Effect, Layer, Option } from "effect"
import { FetchHttpClient } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { SignInSettings } from "./accounts/Auth.ts"
import { FaceChecks } from "./accounts/FaceChecks.ts"
import { accountsLayer } from "./accounts/layer.ts"
import { TextMessages } from "./accounts/TextMessages.ts"
import { CleanUp } from "./CleanUp.ts"
import { ChatDirectory } from "./chat/ChatDirectory.ts"
import { CHAT_LIFETIME } from "./chat/ChatRoom.ts"
import { readCopyKeys } from "./chat/copyKeys.ts"
import { tactChat } from "./chat/TactChat.ts"
import { DemoAccount } from "./demo/DemoAccount.ts"
import { appStore } from "./diamonds/appStore.ts"
import { Purse } from "./diamonds/Purse.ts"
import { playStore } from "./diamonds/playStore.ts"
import { Store } from "./diamonds/Store.ts"
import { AppErrors } from "./errors/AppErrors.ts"
import { Feeds } from "./feed/Feeds.ts"
import { Invites } from "./feed/Invites.ts"
import { Likes } from "./feed/Likes.ts"
import { Scores } from "./feed/Scores.ts"
import { Notifications } from "./notifications/Notifications.ts"
import { Pushes } from "./notifications/Pushes.ts"
import { PushService } from "./notifications/PushService.ts"
import { tellLate } from "./notifications/tellLate.ts"
import { cloudflareAi } from "./profiles/cloudflareAi.ts"
import { cloudflareImages } from "./profiles/cloudflareImages.ts"
import { profilesLayer } from "./profiles/layer.ts"
import { PhotoCheck } from "./profiles/PhotoCheck.ts"
import { TakenDown } from "./profiles/TakenDown.ts"
import { copyKeysConfig, pushConfig, releaseConfig } from "./releaseConfig.ts"
import {
  carryOutDecisions,
  cleanUpEveryHour,
  makeFetch,
  moderationLayer,
  TactHandlers,
} from "./routes.ts"
import { AuthenticationLive } from "./Sessions.ts"
import { safetyLayer } from "./safety/layer.ts"
import { MissedDates } from "./safety/MissedDates.ts"
import { throughAccess } from "./safety/moderators.ts"

const pushService = Effect.map(pushConfig, (keys) =>
  PushService.layer(keys).pipe(Layer.provide(FetchHttpClient.layer)),
)

/** The server that gets deployed. It must never import from ./dev or @tact/api/dev. */
export default Cloudflare.Worker(
  "api",
  {
    main: import.meta.url,
    // Cloudflare would write down each request with the internet address of the phone, also those
    // that bring errors from apps. What the server itself logs is still there.
    observability: { enabled: true, logs: { enabled: true, invocationLogs: false } },
  },
  Effect.gen(function* () {
    const {
      secret,
      google,
      apple,
      testNumbers,
      reviewer,
      photoCheckStandIn,
      photoCheckAi,
      purchaseStandIn,
      appStoreApp,
      playStore: play,
      accessTeam,
      accessAudience,
      ourApps,
      proofNeeded,
      smsapiToken,
      smsapiSender,
    } = yield* releaseConfig
    const moderatorOf = throughAccess({
      team: accessTeam,
      audience: accessAudience,
    })
    const copyKeys = yield* Effect.orDie(Effect.flatMap(copyKeysConfig, readCopyKeys))
    const missedDates = MissedDates.layer()
    const scores = Scores.layer
    const { copies, chatsOf, database, fetch, photoFiles, placeFiles, places } = yield* makeFetch({
      isReturnUrl: (url) => url === APP_RETURN_URL,
      moderationThroughPage: true,
      copyKeys,
    })

    const settings = Layer.succeed(SignInSettings, {
      secret,
      clientIds: { google, apple },
      testNumbers,
      reviewer,
    })
    const texts = Option.match(smsapiToken, {
      onNone: () => TextMessages.none,
      onSome: (token) =>
        TextMessages.smsapi({ token, sender: smsapiSender }).pipe(
          Layer.provide(FetchHttpClient.layer),
        ),
    })
    // Only then, because its bindings don't exist on a developer's computer.
    const ai = photoCheckAi ? yield* cloudflareAi : null
    const squeeze = photoCheckAi ? yield* cloudflareImages : null
    const checkOfRelease = ai === null ? PhotoCheck.none : PhotoCheck.withAi(ai)
    const photoCheck = photoCheckStandIn ? PhotoCheck.standIn(ai) : checkOfRelease
    const sells = appStoreApp !== "" || Option.isSome(play)
    const storeWithoutSales = purchaseStandIn ? Store.standIn : Store.none
    const realStores = Layer.effect(
      Store,
      Effect.gen(function* () {
        return Store.selling({
          appStore: appStoreApp === "" ? null : appStore(appStoreApp),
          google: Option.isNone(play) ? null : yield* playStore(play.value.app, play.value.key),
        })
      }),
    ).pipe(Layer.provide(FetchHttpClient.layer))
    const store = sells ? realStores : storeWithoutSales
    const services = Layer.mergeAll(
      TactHandlers,
      CleanUp.layer,
      moderationLayer(moderatorOf),
      AuthenticationLive,
      RpcSerialization.layerJson,
    ).pipe(
      Layer.provideMerge(
        Layer.mergeAll(
          Invites.layer.pipe(Layer.provideMerge(Feeds.layer)),
          Likes.layer,
          safetyLayer,
          DemoAccount.layer,
        ),
      ),
      Layer.provideMerge(
        Layer.mergeAll(
          profilesLayer,
          chatsOf,
          copies,
          Purse.layer,
          AppErrors.layer,
          // Apps from before the codes are only on the phones of testers.
          FaceChecks.layer({
            withoutCode: testNumbers,
            // Test numbers mark a test server, where apps come straight from Xcode.
            ourApps: { ids: ourApps, development: testNumbers },
            proofNeeded,
          }),
          missedDates,
          scores,
          Notifications.layer,
          places.pipe(Layer.provide(placeFiles)),
        ),
      ),
      Layer.provideMerge(accountsLayer),
      Layer.provideMerge(store),
      Layer.provide([ChatDirectory.layer, photoFiles, settings, texts]),
      Layer.provideMerge(photoCheck),
      Layer.provideMerge(TakenDown.layer(squeeze)),
      Layer.provide(database),
    )
    yield* cleanUpEveryHour(services)
    yield* carryOutDecisions(services)
    yield* tellLate(Pushes.layer.pipe(Layer.provide(yield* pushService), Layer.provide(database)))
    // The RPC server is built for each request. One shared between requests would
    // stay broken if the request that started it was cancelled.
    const rpc = Effect.flatten(RpcServer.toHttpEffect(TactRpcs))
    return { fetch: fetch(rpc).pipe(Effect.provide(services)) }
  }).pipe(
    Effect.provide([
      Layer.unwrap(
        Effect.gen(function* () {
          return tactChat(
            CHAT_LIFETIME,
            yield* pushService,
            yield* Effect.orDie(Effect.flatMap(copyKeysConfig, readCopyKeys)),
            MissedDates.layer(),
            Scores.layer,
          )
        }),
      ),
    ]),
    Effect.provide([
      Cloudflare.D1.QueryDatabaseBinding,
      Cloudflare.Images.ImagesBinding,
      Cloudflare.Queues.EventSourceLive,
      Cloudflare.R2.ReadWriteBucketBinding,
      Cloudflare.Workers.AIBinding,
      Cloudflare.Workers.CronEventSourceLive,
    ]),
  ),
)
