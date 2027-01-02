import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1/SQL"
import {
  AccountError,
  APP_ERRORS_PATH,
  APP_LEVEL_HEADER,
  CHAT_SUBPROTOCOL,
  ChatId,
  CurrentAccount,
  CurrentUser,
  hasWithdrawn,
  INBOX_PATH,
  isClosed,
  type LoginProof,
  OLDEST_LEVEL,
  type Person,
  type PhotoId,
  PROVIDER_RETURN_PATH,
  type SignedIn,
  signedFor,
  TactRpcs,
  UPDATE_NEEDED,
  type UserId,
  WORD_LISTS,
} from "@tact/api"
import { MODERATION_HOST, MODERATION_PATH, ModerationRpcs } from "@tact/api/moderation"
import { Effect, Layer, Schema } from "effect"
import { type Headers, HttpServerRequest, HttpServerResponse } from "effect/http"
import { RpcServer } from "effect/rpc"
import { Accounts, checkedPersonOf, personOf } from "./accounts/Accounts.ts"
import { AuthDatabase } from "./accounts/Auth.ts"
import { FaceChecks } from "./accounts/FaceChecks.ts"
import { Logins } from "./accounts/Logins.ts"
import { PhoneCodes } from "./accounts/PhoneCodes.ts"
import { providerReturn } from "./accounts/providerReturn.ts"
import { CleanUp } from "./CleanUp.ts"
import { ChatCopies } from "./chat/ChatCopies.ts"
import { ChatDirectory, type ListedChat } from "./chat/ChatDirectory.ts"
import { ChatsOf } from "./chat/ChatsOf.ts"
import { CopyBucket, CopyFiles } from "./chat/CopyFiles.ts"
import { chatFileRoute } from "./chat/chatFileRoutes.ts"
import type { CopyKey } from "./chat/copyKeys.ts"
import { TactChat, USER_ID_HEADER } from "./chat/TactChat.ts"
import { TactInbox } from "./chat/TactInbox.ts"
import { TactPerson } from "./chat/TactPerson.ts"
import { Database } from "./Database.ts"
import { DemoAccount } from "./demo/DemoAccount.ts"
import { Purse } from "./diamonds/Purse.ts"
import { APPLE_NEWS_PATH, appleNews } from "./diamonds/storeNews.ts"
import { appErrorsRoute } from "./errors/appErrorsRoute.ts"
import { Files } from "./Files.ts"
import { Feeds } from "./feed/Feeds.ts"
import { Invites } from "./feed/Invites.ts"
import { Likes } from "./feed/Likes.ts"
import { Notifications } from "./notifications/Notifications.ts"
import { PlaceBucket } from "./places/PlaceBucket.ts"
import { PlaceService, Places } from "./places/Places.ts"
import { PhotoFiles } from "./profiles/PhotoFiles.ts"
import { PhotoMatches } from "./profiles/PhotoMatches.ts"
import { Photos } from "./profiles/Photos.ts"
import { ProfileCopies } from "./profiles/ProfileCopies.ts"
import { Profiles } from "./profiles/Profiles.ts"
import { photoRoute } from "./profiles/photoRoutes.ts"
import { TRY_AI_PATH, tryAi } from "./profiles/tryAi.ts"
import { REGION } from "./region.ts"
import { bearerToken } from "./Sessions.ts"
import { Blocks } from "./safety/Blocks.ts"
import { Decisions } from "./safety/Decisions.ts"
import { keptFileRoute } from "./safety/keptFileRoute.ts"
import { LaterDecisions } from "./safety/LaterDecisions.ts"
import { MissedDates } from "./safety/MissedDates.ts"
import { ModerationHandlers } from "./safety/moderationHandlers.ts"
import { type ModeratorOf, moderatorsLayer } from "./safety/moderators.ts"
import { Reports } from "./safety/Reports.ts"
import { SpeechBucket } from "./speech/SpeechBucket.ts"
import { speechRoute } from "./speech/speechRoute.ts"

const isChatId = Schema.is(ChatId)

/** Cloudflare sets this one itself, so nobody can make it up. */
const addressOf = (headers: Headers.Headers) => headers["cf-connecting-ip"]

/** The account that is calling, as `Logins` wants it. */
const caller = Effect.map(CurrentAccount, ({ me, sessionId }) => ({ userId: me.id, sessionId }))

export const TactHandlers = TactRpcs.toLayer(
  Effect.gen(function* () {
    const accounts = yield* Accounts
    const faceChecks = yield* FaceChecks
    const logins = yield* Logins
    const codes = yield* PhoneCodes
    const directory = yield* ChatDirectory
    const chatsOf = yield* ChatsOf
    const profiles = yield* Profiles
    const photos = yield* Photos
    const photoMatches = yield* PhotoMatches
    const profileCopies = yield* ProfileCopies
    const feeds = yield* Feeds
    const likes = yield* Likes
    const invites = yield* Invites
    const demo = yield* DemoAccount
    const purse = yield* Purse
    const blocks = yield* Blocks
    const reports = yield* Reports
    const decisions = yield* Decisions
    const missedDates = yield* MissedDates
    const notifications = yield* Notifications
    const places = yield* Places

    const likeWithLook = Effect.fnUntraced(function* (me: Person, id: UserId) {
      const match = yield* likes.like(me, id)
      if (match === null) return null
      const photo = (yield* photos.listForAll([id])).get(id)?.[0] ?? null
      const about = (yield* profiles.aboutAll([id])).get(id) ?? null
      return { ...match, photo, about }
    })

    /** Someone with a closed account must not free the logins that are banned with it. */
    const openCaller = Effect.flatMap(CurrentAccount, ({ me }) =>
      isClosed(me) ? Effect.fail(new AccountError({ reason: "banned", retryAfter: null })) : caller,
    )

    /** Changes one of the caller's photos and answers with the whole profile. */
    const withPhoto =
      (change: (owner: UserId, id: PhotoId) => Effect.Effect<void>) =>
      ({ id }: { readonly id: PhotoId }) =>
        Effect.flatMap(CurrentUser, (me) => Effect.andThen(change(me.id, id), profiles.mine(me.id)))

    /** Chats as the app lists them, with what each person lets the other one see. */
    const summariesFor = Effect.fnUntraced(function* (chats: ReadonlyArray<ListedChat>) {
      // Those who hide their photos in the feed show them after a match, but not to
      // someone who only sent them a note.
      const unanswered = chats.filter((chat) => chat.unanswered)
      const hiding = yield* feeds.hidingPhotos(unanswered.map(({ peer }) => peer.id))
      const seen = chats.filter((chat) => !(chat.unanswered && hiding.has(chat.peer.id)))
      const theirPhotos = yield* photos.listForAll(seen.map(({ peer }) => peer.id))
      const about = yield* profiles.aboutAll(chats.map(({ peer }) => peer.id))
      return chats.map(({ unanswered: _, ...chat }) => ({
        ...chat,
        photo: theirPhotos.get(chat.peer.id)?.[0] ?? null,
        about: about.get(chat.peer.id) ?? null,
      }))
    })

    /** The chats of someone who can't write now, or can again. */
    const tellChats =
      (id: UserId) =>
      ({ pauseChanged }: { readonly pauseChanged: boolean }) =>
        pauseChanged ? chatsOf.lookAgain(id) : Effect.void

    /** The reviewers find their account as it should be, whichever way they get to it. */
    const enter = (
      proof: LoginProof,
      signIn: Effect.Effect<SignedIn, AccountError>,
    ): Effect.Effect<SignedIn, AccountError> =>
      Effect.flatMap(signIn, (signedIn) =>
        demo.isReviewer(proof)
          ? Effect.andThen(
              demo.prepare(signedIn.me.id),
              Effect.map(accounts.look(signedIn.me.id), (me) => ({ ...signedIn, me })),
            )
          : Effect.succeed(signedIn),
      )

    return {
      SendCode: ({ phone, language }, { headers }) =>
        codes.send(phone, language, addressOf(headers)),
      SignIn: ({ proof }) => enter(proof, accounts.signIn(proof)),

      GetMe: () => Effect.map(CurrentAccount, ({ me }) => me),
      SetBirthDate: ({ birthDate }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => accounts.setBirthDate(me, birthDate)),
      SetPhone: ({ proof }) =>
        Effect.andThen(
          openCaller,
          Effect.flatMap(CurrentAccount, ({ me }) => accounts.setPhone(me, proof)),
        ),
      SwitchAccount: ({ proof }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => enter(proof, accounts.switchAccount(me, proof))),
      SetName: ({ name }) => Effect.flatMap(CurrentAccount, ({ me }) => accounts.setName(me, name)),
      SetMatching: ({ matching }) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          Effect.tap(accounts.setMatching(me, matching), () =>
            hasWithdrawn(me) ? chatsOf.lookAgain(me.id) : Effect.void,
          ),
        ),
      StartFaceCheck: () => Effect.flatMap(CurrentAccount, ({ me }) => faceChecks.start(me)),
      PassFaceCheck: ({ result }) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          Effect.tap(faceChecks.finish(me, result), () =>
            me.faceCheck.state === "neededAgain" ? chatsOf.lookAgain(me.id) : Effect.void,
          ),
        ),
      GetNotify: () => Effect.flatMap(CurrentAccount, ({ me }) => notifications.notify(me.id)),
      SetNotify: ({ notify }) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          Effect.as(notifications.setNotify(me.id, notify), notify),
        ),
      SetPushAddress: ({ address }) =>
        Effect.flatMap(CurrentAccount, ({ sessionId }) =>
          notifications.setAddress(sessionId, address),
        ),
      UseInvite: ({ code }) => Effect.flatMap(CurrentAccount, ({ me }) => invites.use(me.id, code)),
      GetWordLists: () => Effect.succeed(WORD_LISTS),
      SignOut: (_, { headers }) => accounts.signOut(bearerToken(headers)),
      SignOutOthers: () =>
        Effect.flatMap(CurrentAccount, (account) =>
          // The other phones may have a chat open, which nobody checks again by itself.
          Effect.andThen(accounts.signOutOthers(account), chatsOf.disconnect(account.me.id)),
        ),

      WithdrawConsent: () =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          // Nobody sees their photos any more, so the comparison has no purpose either.
          photoMatches.stop(me.id).pipe(
            Effect.andThen(accounts.withdrawConsent(me)),
            Effect.tap(() => chatsOf.lookAgain(me.id)),
          ),
        ),
      AgreeAgain: ({ consent }) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          Effect.tap(accounts.agreeAgain(me, consent), () => chatsOf.lookAgain(me.id)),
        ),
      DeleteAccount: () =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          profileCopies
            .keep(me.id)
            .pipe(
              Effect.andThen(accounts.deleteAccount(me.id)),
              Effect.andThen(photos.deleteFiles(me.id)),
              Effect.andThen(chatsOf.leave(me.id)),
            ),
        ),

      ListLogins: () => Effect.flatMap(caller, ({ userId }) => logins.list(userId)),
      SendOwnCode: ({ language }, { headers }) =>
        Effect.flatMap(caller, ({ userId }) =>
          logins.sendOwnCode(userId, language, addressOf(headers)),
        ),
      ConfirmItsMe: ({ proof }) => Effect.flatMap(caller, (me) => logins.confirm(me, proof)),
      ConnectLogin: ({ proof }) => Effect.flatMap(openCaller, (me) => logins.connect(me, proof)),
      DisconnectLogin: ({ kind }) =>
        Effect.flatMap(openCaller, (me) => logins.disconnect(me, kind)),

      Appeal: ({ id, reason, note }) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          decisions
            .appeal(me.id, id, reason, note)
            .pipe(Effect.flatMap(tellChats(me.id)), Effect.andThen(accounts.look(me.id))),
        ),
      AnswerMissedDate: ({ id, answer }) =>
        Effect.flatMap(CurrentAccount, ({ me }) => missedDates.answer(me.id, id, answer)),
      GetSafetyNews: () => Effect.flatMap(CurrentAccount, ({ me }) => decisions.newsFor(me.id)),
      ReadSafetyNews: (read) =>
        Effect.flatMap(CurrentAccount, ({ me }) =>
          Effect.flatMap(decisions.markRead(me.id, read.decisions, read.answers), tellChats(me.id)),
        ),

      GetMyProfile: () => Effect.flatMap(CurrentUser, (me) => profiles.mine(me.id)),
      SaveProfile: ({ change }) =>
        Effect.flatMap(CurrentUser, (me) => profiles.save(me.id, change)),
      RemovePhoto: withPhoto(photos.remove),
      MakeMainPhoto: withPhoto(photos.makeMain),
      OrderPhotos: ({ ids }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photos.order(me.id, ids), profiles.mine(me.id)),
        ),
      CaptionVideo: ({ id, captions }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photos.caption(me.id, id, captions), profiles.mine(me.id)),
        ),
      BlurPhoto: ({ id, blur }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photos.blur(me.id, id, blur), profiles.mine(me.id)),
        ),
      AskAboutPhoto: withPhoto(photos.askPerson),
      AppealPhoto: ({ id, note }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photos.appeal(me.id, id, note), profiles.mine(me.id)),
        ),
      AgreeToComparing: ({ consent }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photoMatches.agree(me.id, consent), profiles.mine(me.id)),
        ),
      StopComparing: () =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(photoMatches.stop(me.id), profiles.mine(me.id)),
        ),
      SavePhotoMatches: ({ matches }) =>
        Effect.gen(function* () {
          const me = yield* accounts.look((yield* CurrentUser).id)
          const known = (yield* photoMatches.mine(me.id))?.photos ?? []
          yield* faceChecks.useCode(me, matches, signedFor(matches)).pipe(
            Effect.flatMap((appProof) => photoMatches.add(me.id, matches.photos, appProof)),
            // The first answer may have got lost on its way to the phone.
            Effect.catch((expired) =>
              matches.photos.every((id) => known.includes(id)) ? Effect.void : Effect.fail(expired),
            ),
          )
          return yield* profiles.mine(me.id)
        }),
      FinishProfile: () =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.andThen(profiles.finish(me.id), accounts.look(me.id)),
        ),

      ListChats: () =>
        Effect.gen(function* () {
          const me = yield* CurrentUser
          yield* feeds.wasHere(me.id)
          return yield* summariesFor(yield* directory.listFor(me.id))
        }),

      MessagesArrived: ({ chats }) =>
        Effect.flatMap(CurrentUser, (me) => chatsOf.arrived(me.id, chats)),

      GetPerson: ({ id }) =>
        Effect.gen(function* () {
          const me = yield* CurrentUser
          const chat = yield* directory.openWith(me.id, id)
          return chat === null
            ? yield* invites.person(me.id, id)
            : yield* feeds.person(me.id, id, chat)
        }),
      GetFeed: () => Effect.flatMap(CurrentUser, (me) => feeds.open(me.id)),
      Skip: ({ ids }) => Effect.flatMap(CurrentUser, (me) => feeds.skip(me.id, ids)),
      SetFilters: ({ filters }) =>
        Effect.flatMap(CurrentUser, (me) => feeds.setFilters(me.id, filters)),
      SetSquare: ({ square }) =>
        Effect.flatMap(CurrentUser, (me) => feeds.setSquare(me.id, square)),
      GetSeenBy: () => Effect.flatMap(CurrentUser, (me) => feeds.seenBy(me.id)),
      SetSeenBy: ({ seenBy }) =>
        Effect.flatMap(CurrentUser, (me) => Effect.as(feeds.setSeenBy(me.id, seenBy), seenBy)),
      Like: ({ id }) =>
        Effect.flatMap(CurrentUser, (me) =>
          Effect.map(likeWithLook(me, id), (match) => ({ match })),
        ),
      SendNote: ({ id, to, text }) =>
        Effect.gen(function* () {
          const me = yield* CurrentUser
          const chatId = yield* likes.sendNote(me, to, { id, text })
          const chats = yield* directory.listFor(me.id)
          const [chat = null] = yield* summariesFor(chats.filter((chat) => chat.id === chatId))
          return { chatId, chat }
        }),

      GetInvite: () => Effect.flatMap(CurrentUser, (me) => invites.mine(me.id)),
      SetInvite: ({ on }) => Effect.flatMap(CurrentUser, (me) => invites.set(me.id, on)),
      GetInviter: () => Effect.flatMap(CurrentUser, (me) => invites.inviter(me.id)),
      OpenInvite: ({ code }) => Effect.flatMap(CurrentUser, (me) => invites.open(me.id, code)),
      AnswerInviter: ({ id, hello }) =>
        Effect.gen(function* () {
          const me = yield* CurrentUser
          const inviter = id ?? (yield* invites.inviter(me.id))?.id
          if (inviter === undefined) return null
          const isHello = yield* invites.answer(me.id, inviter, hello)
          if (!isHello) return null
          // They may have liked each other's profile in the feed before. Without a photo yet,
          // the hello waits, and the heart of the other one makes the match.
          return yield* likeWithLook(me, inviter).pipe(
            Effect.catchTag("LikeRefused", () => Effect.succeed(null)),
          )
        }),
      ListInvited: () => Effect.flatMap(CurrentUser, (me) => invites.waiting(me.id)),
      DismissInvited: ({ id }) => Effect.flatMap(CurrentUser, (me) => invites.dismiss(me.id, id)),

      FindPlaces: (search) => Effect.flatMap(CurrentUser, (me) => places.find(me.id, search)),

      GetDiamonds: () => Effect.flatMap(CurrentAccount, ({ me }) => purse.look(me.id)),
      BuyDiamonds: ({ purchase }) =>
        Effect.flatMap(CurrentUser, (me) => purse.buy(me.id, purchase)),

      ListBlocked: () => Effect.flatMap(CurrentUser, (me) => blocks.list(me.id)),
      Block: ({ id }) => Effect.flatMap(CurrentUser, (me) => blocks.add(me.id, id)),
      Unblock: ({ id }) => Effect.flatMap(CurrentUser, (me) => blocks.remove(me.id, id)),
      ListEndedChats: () => Effect.flatMap(CurrentUser, (me) => directory.endedFor(me.id)),
      Report: ({ id, ...report }) =>
        Effect.flatMap(CurrentUser, (me) => reports.add(me.id, { about: id, ...report })),
    }
  }),
)

/**
 * Reads who wants to open a WebSocket. A browser can't send headers with one, so the
 * token comes as a second subprotocol. Answers with a refusal when it is no such request.
 */
const liveCaller = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const accounts = yield* Accounts
  if (request.headers.upgrade?.toLowerCase() !== "websocket") {
    return HttpServerResponse.empty({ status: 426 })
  }
  const [protocol, token = ""] = (request.headers["sec-websocket-protocol"] ?? "")
    .split(",")
    .map((part) => part.trim())
  if (protocol !== CHAT_SUBPROTOCOL) return HttpServerResponse.empty({ status: 400 })
  return { request, account: yield* accounts.verify(token) }
})

/** Connects the app to its own inbox. That needs no face check, just like the list of chats. */
const liveInbox = Effect.fn("liveInbox")(function* (inboxes: Effect.Success<typeof TactInbox>) {
  const caller = yield* liveCaller
  if (!("account" in caller)) return caller
  const me = yield* personOf(caller.account)
  return yield* inboxes.jurisdiction(REGION).getByName(me.id).fetch(caller.request)
})

/** Connects a signed-in person to one chat's Durable Object. */
const liveChat = Effect.fn("liveChat")(function* (
  chats: Effect.Success<typeof TactChat>,
  chatId: ChatId,
) {
  const caller = yield* liveCaller
  if (!("account" in caller)) return caller
  const { request, account } = caller
  const me = yield* checkedPersonOf(account)
  // Replaces whatever the phone put in this header, and drops its token.
  const headers = { ...request.headers, [USER_ID_HEADER]: me.id }
  return yield* chats
    .jurisdiction(REGION)
    .getByName(chatId)
    .fetch(request.modify({ headers: headers as never }))
})

/** The calls of the moderators' page. */
const moderation = Effect.flatten(RpcServer.toHttpEffect(ModerationRpcs))

/** What they need, and who may make them. */
export const moderationLayer = (moderatorOf: ModeratorOf) =>
  Layer.merge(ModerationHandlers, moderatorsLayer(moderatorOf))

/** Everything both servers share. They differ in settings, calls and chat length. */
export const makeFetch = (options: {
  /** Where a login from Google or Apple may be sent. */
  readonly isReturnUrl: (url: string) => boolean
  /** Whether moderators' calls may only come through the Worker of their page. */
  readonly moderationThroughPage: boolean
  /** Without any, ended chats leave no copy. */
  readonly copyKeys: ReadonlyArray<CopyKey>
}) =>
  Effect.gen(function* () {
    const chats = yield* TactChat
    const people = yield* TactPerson
    const inboxes = yield* TactInbox
    const files = yield* Cloudflare.R2.ReadWriteBucket(yield* Files)
    const placeBucket = yield* Cloudflare.R2.ReadWriteBucket(yield* PlaceBucket)
    const speechBucket = yield* Cloudflare.R2.ReadWriteBucket(yield* SpeechBucket)
    const copyBucket = yield* Cloudflare.R2.ReadWriteBucket(yield* CopyBucket)
    const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
    const database = Layer.merge(D1.D1Layer(d1), Layer.effect(AuthDatabase, d1.raw))

    const fetch = <E, R>(rpc: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        // Effect's RPC client calls "/rpc/".
        const url = new URL(request.url, "http://tact")
        const pathname = url.pathname.replace(/\/$/, "")
        if (pathname === "/health") return HttpServerResponse.text("ok")
        if (pathname === CLEAN_UP_PATH) {
          const late = yield* (yield* CleanUp).late
          return late === null
            ? HttpServerResponse.text("ok")
            : HttpServerResponse.text(late, { status: 503 })
        }
        if (pathname === "/rpc" && request.method === "POST") {
          // The first builds didn't send it yet.
          const level = Number(request.headers[APP_LEVEL_HEADER] ?? 1)
          if (level < OLDEST_LEVEL) return HttpServerResponse.empty({ status: UPDATE_NEEDED })
          return yield* rpc
        }
        if (pathname === APP_ERRORS_PATH && request.method === "POST") return yield* appErrorsRoute
        if (pathname === MODERATION_PATH && request.method === "POST") {
          const isFromPage = Effect.map(
            Effect.orDie(HttpServerRequest.toWeb(request)),
            ({ url }) => new URL(url).hostname === MODERATION_HOST,
          )
          if (options.moderationThroughPage && !(yield* isFromPage)) {
            return HttpServerResponse.empty({ status: 404 })
          }
          return yield* moderation
        }
        if (pathname === PROVIDER_RETURN_PATH && request.method === "POST") {
          return yield* providerReturn(options.isReturnUrl)
        }
        if (pathname === APPLE_NEWS_PATH && request.method === "POST") return yield* appleNews
        if (pathname === TRY_AI_PATH && request.method === "PUT") {
          return yield* tryAi(url.searchParams.get("kind") === "video")
        }
        const photo = photoRoute(request.method, url)
        if (photo !== undefined) return yield* photo
        const keptFile = keptFileRoute(request.method, url)
        if (keptFile !== undefined) return yield* keptFile
        const chatFile = chatFileRoute(request.method, url, (id) =>
          isChatId(id) ? chats.jurisdiction(REGION).getByName(id) : undefined,
        )
        if (chatFile !== undefined) return yield* chatFile
        const speech = speechRoute(request.method, url, speechBucket)
        if (speech !== undefined) return yield* speech
        if (pathname === INBOX_PATH) return yield* liveInbox(inboxes)
        const chatId = /^\/chats\/([^/]+)\/live$/.exec(pathname)?.[1]
        if (isChatId(chatId)) return yield* liveChat(chats, chatId)
        return HttpServerResponse.empty({ status: 404 })
      }).pipe(
        Effect.catchTag(
          ["Unauthorized", "SignUpUnfinished", "ConsentWithdrawn", "AccountClosed"],
          () => Effect.succeed(HttpServerResponse.empty({ status: 401 })),
        ),
        Effect.catchTag("FaceCheckNeeded", () =>
          Effect.succeed(HttpServerResponse.empty({ status: 403 })),
        ),
      )

    const here = chats.jurisdiction(REGION)
    const chatsOf = ChatsOf.layer({
      open: (chat) => here.getByName(chat.id).open(chat),
      play: (id, steps) => here.getByName(id).play(steps),
      end: (id) => here.getByName(id).end(),
      lookAgain: (id) => here.getByName(id).lookAgain(),
      disconnect: (id, who) => here.getByName(id).disconnect(who),
      profileChanged: (who) => inboxes.jurisdiction(REGION).getByName(who).profileChanged(),
      disconnectInbox: (who) => inboxes.jurisdiction(REGION).getByName(who).disconnect(),
      arrived: (id, who, seq) => here.getByName(id).arrived(who, seq),
      copyFor: (id, reader) => here.getByName(id).copyFor(reader),
      openPhoto: (id, photo, key) => here.getByName(id).openPhoto(photo, key),
      decideFile: (id, file, state) => here.getByName(id).decideFile(file, state),
      clipPart: (id, clip, key, part) => here.getByName(id).clipPart(clip, key, part),
      forget: (id) =>
        Effect.andThen(
          people.jurisdiction(REGION).getByName(id).forget(),
          inboxes.jurisdiction(REGION).getByName(id).forget(),
        ),
    })
    const photoFiles = PhotoFiles.layer(files)
    const copies = Layer.merge(
      ChatCopies.layer(options.copyKeys),
      ProfileCopies.layer(options.copyKeys).pipe(Layer.provide(photoFiles)),
    ).pipe(Layer.provide(CopyFiles.layer(copyBucket)))
    const places = Places.layer((id) => people.jurisdiction(REGION).getByName(id).countSearch())
    const placeFiles = PlaceService.inFiles(placeBucket)
    return { copies, chats: here, chatsOf, database, fetch, photoFiles, placeFiles, places }
  })

/** Says whether that works. A GitHub workflow asks, see .github/workflows/watch.yml. */
const CLEAN_UP_PATH = "/health/clean-up"

/**
 * Moderators can take back a decision for a few minutes. This does those that are over that. The
 * page does it too, but nobody has it open all day.
 */
export const carryOutDecisions = <E, R>(services: Layer.Layer<LaterDecisions, E, R>) =>
  Cloudflare.Workers.cron("* * * * *", () =>
    Effect.flatMap(LaterDecisions, (later) => later.carryOut).pipe(
      Effect.provide(services),
      Effect.tapCause((cause) => Effect.logError("Decisions were not carried out", cause)),
    ),
  )

/** Every hour. Not on the full hour, when everyone's jobs run. */
export const CLEAN_UP_AT = "17 * * * *"

export const cleanUpEveryHour = <E, R>(services: Layer.Layer<CleanUp, E, R>) =>
  Cloudflare.Workers.cron(CLEAN_UP_AT, () =>
    Effect.flatMap(CleanUp, (cleanUp) => cleanUp.run).pipe(
      Effect.provide(services),
      // Alchemy drops failures without a word. The next hour tries again.
      Effect.tapCause((cause) => Effect.logError("The hourly clean-up failed", cause)),
    ),
  )
