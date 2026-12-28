import * as Cloudflare from "@alchemy.run/cloudflare"
import { CurrentAccount, CurrentUser, Person, PhoneNumber, PICKS_FOR_BADGE } from "@tact/api"
import { DevRpcs, TEST_MODERATOR_KEY, TEST_PROVIDER_PATH, TestRpcs } from "@tact/api/dev"
import { Config, Duration, Effect, Layer, Option, Redacted, Schema } from "effect"
import { HttpMiddleware, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { SqlClient } from "effect/sql"
import { Accounts } from "../accounts/Accounts.ts"
import { SignInSettings } from "../accounts/Auth.ts"
import { FaceChecks } from "../accounts/FaceChecks.ts"
import { accountsLayer } from "../accounts/layer.ts"
import { TextMessages } from "../accounts/TextMessages.ts"
import { CleanUp } from "../CleanUp.ts"
import { ChatDirectory } from "../chat/ChatDirectory.ts"
import { CHAT_LIFETIME } from "../chat/ChatRoom.ts"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { readCopyKeys } from "../chat/copyKeys.ts"
import type { DateTimes } from "../chat/Dates.ts"
import { tactChat } from "../chat/TactChat.ts"
import { DemoAccount } from "../demo/DemoAccount.ts"
import { Purse } from "../diamonds/Purse.ts"
import { Store } from "../diamonds/Store.ts"
import { Feeds } from "../feed/Feeds.ts"
import { Invites } from "../feed/Invites.ts"
import { Likes } from "../feed/Likes.ts"
import { Scores } from "../feed/Scores.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { Pushes } from "../notifications/Pushes.ts"
import { PushService } from "../notifications/PushService.ts"
import { tellLate } from "../notifications/tellLate.ts"
import { PlaceService } from "../places/Places.ts"
import { profilesLayer } from "../profiles/layer.ts"
import { PhotoCheck } from "../profiles/PhotoCheck.ts"
import { Photos } from "../profiles/Photos.ts"
import { Profiles } from "../profiles/Profiles.ts"
import { TakenDown } from "../profiles/TakenDown.ts"
import { newChatId } from "../region.ts"
import {
  carryOutDecisions,
  cleanUpEveryHour,
  makeFetch,
  moderationLayer,
  TactHandlers,
} from "../routes.ts"
import { AuthenticationLive, bearerToken } from "../Sessions.ts"
import { safetyLayer } from "../safety/layer.ts"
import { MissedDates } from "../safety/MissedDates.ts"
import { isTestToken, testProviderPage } from "./testProvider.ts"
import { testSqueeze } from "./testSqueeze.ts"

const testSettings = Layer.succeed(SignInSettings, {
  secret: Redacted.make("only-for-development-and-not-secret-at-all"),
  clientIds: { google: ["test"], apple: ["test"] },
  reviewer: { phone: PhoneNumber.make("+48101234567"), code: Redacted.make("123456") },
  isTestToken,
})

/** Texts go nowhere, newest first. The app reads the code from here. */
const texts: Array<{ readonly to: PhoneNumber; readonly text: string }> = []
const testTexts = Layer.succeed(TextMessages, {
  send: (to, text) =>
    Effect.andThen(
      Effect.sync(() => texts.unshift({ to, text })),
      Effect.log(`Text to ${to}: ${text}`),
    ),
})

/** Phones are told nothing. The log shows what they would have been told. */
const testPushes = Layer.succeed(PushService, {
  send: ({ platform }, line) =>
    Effect.as(Effect.log(`Notification to ${platform}: ${line}`), "sent" as const),
})

/** A few made-up places around the middle of Warsaw, whatever someone looks for. */
const testPlaces = Layer.succeed(PlaceService, {
  find: () =>
    Effect.succeed([
      {
        name: "Café by the old bridge",
        address: "Warsaw",
        spot: { latitude: 52.2497, longitude: 21.0222 },
      },
      {
        name: "Tea house in the park",
        address: "Warsaw",
        spot: { latitude: 52.2151, longitude: 21.0355 },
      },
      {
        name: "Records and cake",
        address: "Warsaw",
        spot: { latitude: 52.2297, longitude: 21.0122 },
      },
    ]),
})

/** Asks both questions soon after a yes, whatever day they picked. */
const soon = (after: Duration.Duration): DateTimes => ({
  stillOnFrom: ({ agreedAt }) => agreedAt + Duration.toMillis(after),
  remindAt: ({ agreedAt }) => agreedAt + Duration.toMillis(after),
  howFrom: ({ agreedAt }) => agreedAt + 2 * Duration.toMillis(after),
  waitedAt: ({ hereAt }) => hereAt + Duration.toMillis(after),
})

const questionsAfter = Config.option(Config.Duration("TACT_DEV_DATE_QUESTIONS"))

/** Missed dates count in development. */
const missedDatesWith = (askedAfter: Option.Option<Duration.Duration>) =>
  MissedDates.layer({
    isOn: true,
    ...(Option.isSome(askedAfter) && { askedAfter: askedAfter.value }),
  })

/** Copies are on in development. This key protects nothing. */
const DEV_COPY_KEYS = Redacted.make(`1:${btoa("only-for-development-not-secret!")}`)

const decodePeople = Schema.decodeUnknownEffect(Schema.Array(Person))

/** The server for local development: stand-ins for everything that costs money. */
export default Cloudflare.Worker(
  "api",
  {
    main: import.meta.url,
    dev: {
      // Lets a phone on the same Wi-Fi reach it.
      host: "0.0.0.0",
      // The app expects this port, so a taken one is an error. Tests use another.
      port: Number(process.env.TACT_DEV_PORT ?? 1337),
      strictPort: true,
    },
  },
  Effect.gen(function* () {
    // Expo and browsers each have their own address to return to.
    const copyKeys = yield* Effect.orDie(readCopyKeys(DEV_COPY_KEYS))
    const { copies, chats, chatsOf, database, fetch, photoFiles, places } = yield* makeFetch({
      isReturnUrl: () => true,
      // `pnpm moderation` calls from another port.
      moderationThroughPage: false,
      copyKeys,
    })

    const testHandlers = TestRpcs.toLayer(
      Effect.gen(function* () {
        const sql = yield* SqlClient.SqlClient
        const accounts = yield* Accounts
        const photos = yield* Photos
        const told = yield* ChatsOf
        const profiles = yield* Profiles
        const othersThan = (me: Person) =>
          sql`SELECT user_id AS id, name FROM profiles JOIN face_checks USING (user_id)
              WHERE passed_at IS NOT NULL AND asked_again_at IS NULL
                AND birth_date IS NOT NULL AND name IS NOT NULL AND sex IS NOT NULL
                AND user_id <> ${me.id} AND EXISTS (SELECT 1 FROM consents
                  WHERE consents.user_id = profiles.user_id AND about = 'matching'
                    AND withdrawn_at IS NULL)
              ORDER BY created_at DESC LIMIT 50`.pipe(Effect.flatMap(decodePeople), Effect.orDie)
        return {
          ReadTestText: ({ ending }) =>
            Effect.sync(() => texts.find(({ to }) => to.endsWith(ending))?.text ?? null),
          ListTestPeople: () => Effect.flatMap(CurrentUser, othersThan),
          StartTestChat: ({ with: peerId }) =>
            Effect.gen(function* () {
              const me = yield* CurrentUser
              const peer = (yield* othersThan(me)).find((person) => person.id === peerId)
              if (peer === undefined) return yield* Effect.die("Nobody here has this id")
              const id = newChatId()
              const { endsAt } = yield* chats.getByName(id).open({ id, people: [me, peer] })
              return { id, peer, photo: null, about: null, endsAt }
            }),
          AskMeForFaceCheck: () =>
            Effect.flatMap(CurrentAccount, ({ me }) =>
              Effect.tap(accounts.askForFaceCheck(me.id), () => told.lookAgain(me.id)),
            ),
          EarnBadges: ({ badges }) =>
            Effect.gen(function* () {
              const me = yield* CurrentUser
              for (const badge of badges) {
                yield* sql`DELETE FROM badge_picks WHERE receiver_id = ${me.id} AND badge = ${badge}`
                for (let nth = 0; nth < PICKS_FOR_BADGE; nth++) {
                  yield* sql`INSERT INTO badge_picks (receiver_id, badge, counts_from)
                    VALUES (${me.id}, ${badge}, 0)`
                }
              }
            }).pipe(Effect.orDie),
          DecideMyPhoto: ({ id, state }) =>
            Effect.flatMap(CurrentUser, (me) =>
              photos
                .decide(id, state)
                .pipe(
                  Effect.andThen(told.profileChanged(me.id)),
                  Effect.andThen(profiles.mine(me.id)),
                ),
            ),
        }
      }),
    )

    const services = Layer.mergeAll(
      testHandlers,
      TactHandlers,
      CleanUp.layer,
      // No Cloudflare Access here. `pnpm moderation` sends the key along.
      moderationLayer((headers) =>
        Effect.succeed(bearerToken(headers) === TEST_MODERATOR_KEY ? "Test" : null),
      ),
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
          profilesLayer({ comparesPhotos: true }),
          chatsOf,
          copies,
          Purse.layer,
          FaceChecks.layer({
            withoutCode: true,
            ourApps: { ids: [], development: false },
            proofNeeded: false,
          }),
          missedDatesWith(yield* questionsAfter),
          Scores.layer({ isOn: true, sinceConsent: 1 }),
          Notifications.layer,
          places.pipe(Layer.provide(testPlaces)),
        ),
      ),
      Layer.provideMerge(accountsLayer),
      Layer.provideMerge(Store.standIn),
      Layer.provide([ChatDirectory.layer, photoFiles, testSettings, testTexts]),
      Layer.provideMerge(PhotoCheck.standIn(null)),
      Layer.provideMerge(TakenDown.layer(testSqueeze)),
      Layer.provide(database),
    )
    yield* cleanUpEveryHour(services)
    yield* carryOutDecisions(services)
    yield* tellLate(Pushes.layer.pipe(Layer.provide(testPushes), Layer.provide(database)))
    const rpc = Effect.flatten(RpcServer.toHttpEffect(DevRpcs))
    const withTestProvider = Effect.gen(function* () {
      const request = yield* HttpServerRequest.HttpServerRequest
      const { pathname } = new URL(request.url, "http://tact")
      if (pathname === TEST_PROVIDER_PATH) return HttpServerResponse.html(testProviderPage)
      return yield* fetch(rpc)
    })
    // The app in a browser is on another port, so it needs CORS. Phones don't.
    return { fetch: HttpMiddleware.cors()(withTestProvider).pipe(Effect.provide(services)) }
  }).pipe(
    Effect.provide(
      Layer.unwrap(
        Effect.gen(function* () {
          const lifetime = yield* Config.Duration("TACT_DEV_CHAT_LIFETIME").pipe(
            Config.withDefault(CHAT_LIFETIME),
          )
          const after = yield* questionsAfter
          const copyKeys = yield* Effect.orDie(readCopyKeys(DEV_COPY_KEYS))
          return tactChat(
            lifetime,
            testPushes,
            copyKeys,
            missedDatesWith(after),
            Scores.layer({ isOn: true, sinceConsent: 1 }),
            Option.getOrUndefined(Option.map(after, soon)),
          )
        }),
      ),
    ),
    Effect.provide([
      Cloudflare.D1.QueryDatabaseBinding,
      Cloudflare.Queues.EventSourceLive,
      Cloudflare.R2.ReadWriteBucketBinding,
      Cloudflare.Workers.CronEventSourceLive,
    ]),
  ),
)
