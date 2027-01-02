import * as Cloudflare from "@alchemy.run/cloudflare"
import * as D1 from "@alchemy.run/cloudflare/D1/SQL"
import { SqliteClient } from "@effect/sql-sqlite-do"
import {
  CHAT_SUBPROTOCOL,
  ChatClose,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  type ChatPhotoRefusal,
  type ClipKind,
  type MessageId,
  UserId,
} from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, type Duration, Effect, Layer, Schema } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import type { SqlClient } from "effect/sql"
import { Database } from "../Database.ts"
import { Files } from "../Files.ts"
import type { Scores } from "../feed/Scores.ts"
import { addLate, LateNotifications } from "../notifications/LateNotifications.ts"
import type { LateNotification } from "../notifications/Pushes.ts"
import { Pushes } from "../notifications/Pushes.ts"
import type { PushService } from "../notifications/PushService.ts"
import { Badges } from "../profiles/Badges.ts"
import { REGION } from "../region.ts"
import { LateCancels } from "../safety/LateCancels.ts"
import type { MissedDates } from "../safety/MissedDates.ts"
import { ChatCopies } from "./ChatCopies.ts"
import { ChatDirectory, type ChatStep, type NewChat } from "./ChatDirectory.ts"
import { ChatFiles } from "./ChatFiles.ts"
import {
  AllChats,
  type ChatCopy,
  ChatHost,
  ChatRoom,
  type DecidedState,
  Inboxes,
  type NewChatClip,
  type NewChatPhoto,
  Phones,
} from "./ChatRoom.ts"
import { CopyBucket, CopyFiles } from "./CopyFiles.ts"
import type { CopyKey } from "./copyKeys.ts"
import type { DateTimes } from "./Dates.ts"
import { makeRequestLimit } from "./requestLimit.ts"
import { TactInbox, tactInbox } from "./TactInbox.ts"
import { TactPerson, tactPerson } from "./TactPerson.ts"

/** Set by the Worker after it checked who is connecting. */
export const USER_ID_HEADER = "x-tact-user-id"

const encodeEvent = Schema.encodeSync(ChatEventJson)
const decodeCommand = Schema.decodeUnknownEffect(ChatCommandJson)

/** The Durable Object that holds one chat. */
export class TactChat extends Cloudflare.DurableObject<
  TactChat,
  {
    readonly open: (chat: NewChat) => Effect.Effect<{ readonly endsAt: number | null }>
    readonly lookAgain: () => Effect.Effect<void>
    readonly play: (steps: ReadonlyArray<ChatStep>) => Effect.Effect<void>
    readonly end: () => Effect.Effect<void>
    /** Closes the connections of one person. A phone that is still signed in connects again. */
    readonly disconnect: (userId: UserId) => Effect.Effect<void>
    readonly arrived: (userId: UserId, seq: number) => Effect.Effect<void>
    readonly copyFor: (userId: UserId) => Effect.Effect<ChatCopy>
    /** Says why the photo was not added, or null when it was. */
    readonly addPhoto: (
      userId: UserId,
      photo: NewChatPhoto,
    ) => Effect.Effect<ChatPhotoRefusal | null>
    readonly openPhoto: (id: MessageId, key: string) => Effect.Effect<Uint8Array | null>
    readonly decideFile: (id: MessageId, state: DecidedState) => Effect.Effect<void>
    readonly addClip: (userId: UserId, clip: NewChatClip) => Effect.Effect<ChatPhotoRefusal | null>
    readonly findClip: (
      id: MessageId,
      key: string,
    ) => Effect.Effect<{ readonly length: number; readonly kind: ClipKind } | null>
    readonly clipPart: (
      id: MessageId,
      key: string,
      part: number,
    ) => Effect.Effect<Uint8Array | null>
  }
>()("TactEuChat") {}

export const tactChat = (
  lifetime: Duration.Duration,
  pushService: Layer.Layer<PushService, never, SqlClient.SqlClient>,
  copyKeys: ReadonlyArray<CopyKey>,
  missedDates: Layer.Layer<MissedDates, never, SqlClient.SqlClient>,
  scores: Layer.Layer<Scores, never, SqlClient.SqlClient>,
  dateTimes?: DateTimes,
) =>
  TactChat.make(
    Effect.gen(function* () {
      const state = yield* Cloudflare.DurableObjectState
      const d1 = yield* Cloudflare.D1.QueryDatabase(Database)
      const files = yield* Cloudflare.R2.ReadWriteBucket(yield* Files)
      const copyBucket = yield* Cloudflare.R2.ReadWriteBucket(yield* CopyBucket)
      const lateNotifications = yield* Cloudflare.Queues.WriteQueue(yield* LateNotifications)
      const inDatabase = Layer.mergeAll(
        ChatDirectory.layer,
        missedDates,
        scores,
        ChatCopies.layer(copyKeys).pipe(Layer.provide(CopyFiles.layer(copyBucket))),
        Badges.layer,
        LateCancels.layer,
        Pushes.layer.pipe(Layer.provide(pushService)),
      ).pipe(Layer.provide(D1.D1Layer(d1)))
      const people = (yield* TactPerson).jurisdiction(REGION)
      const inboxObjects = (yield* TactInbox).jurisdiction(REGION)

      return Effect.gen(function* () {
        const runtime = yield* Effect.context<RuntimeContext>()

        /** The open connections of one person, or of both. */
        const socketsOf = Effect.fnUntraced(function* (only: UserId | undefined) {
          const all = yield* state.getWebSockets()
          if (only === undefined) return all
          return yield* Effect.filter(all, (socket) =>
            socket.getAttachment(UserId).pipe(
              Effect.map((userId) => userId === only),
              Effect.orElseSucceed(() => false),
            ),
          )
        })

        const host = ChatHost.of({
          setAlarm: (at) => state.storage.setAlarm(at).pipe(Effect.provideContext(runtime)),
          broadcast: (event, only) =>
            Effect.gen(function* () {
              for (const socket of yield* socketsOf(only)) yield* sendTo(socket, event)
            }).pipe(Effect.provideContext(runtime)),
          disconnect: (only) =>
            Effect.gen(function* () {
              for (const socket of yield* socketsOf(only)) yield* endFor(socket)
            }).pipe(Effect.provideContext(runtime)),
          wipe: state.storage.deleteAll().pipe(Effect.provideContext(runtime)),
        })

        const allChats = AllChats.of({
          countMessage: (userId) =>
            people
              .getByName(userId)
              .countMessage()
              .pipe(
                Effect.timeout("3 seconds"),
                // Chatting matters more than counting, and this chat has its own limit.
                Effect.catchCause((cause) =>
                  Effect.as(Effect.logError("A message was not counted", cause), 0),
                ),
                Effect.provideContext(runtime),
              ),
        })
        const pushes = Context.get(yield* Layer.build(inDatabase), Pushes)
        const notify = Effect.fnUntraced(
          function* (telling: Effect.Effect<ReadonlyArray<LateNotification>>) {
            const late = yield* telling
            if (late.length === 0) return
            yield* addLate(lateNotifications, late)
          },
          Effect.catchCause((cause) =>
            Effect.logError("A notification will not be tried again", cause),
          ),
        )
        const inboxes = Inboxes.of({
          tell: (userId, news, number, quietly) =>
            inboxObjects
              .getByName(userId)
              .tell(news, number)
              .pipe(
                Effect.timeout("5 seconds"),
                Effect.orDie,
                // The chat doesn't wait for Apple and Google.
                Effect.flatMap((isNews) =>
                  isNews && !quietly
                    ? state.waitUntil(notify(pushes.newMessage(userId, news.id)))
                    : Effect.void,
                ),
                Effect.provideContext(runtime),
              ),
          remove: (userId, id) =>
            inboxObjects
              .getByName(userId)
              .remove(id)
              .pipe(Effect.timeout("5 seconds"), Effect.orDie, Effect.provideContext(runtime)),
        })
        const phones = Phones.of({
          tellOfDate: (userId, id, news) =>
            state
              .waitUntil(notify(pushes.aboutDate(userId, id, news)))
              .pipe(Effect.provideContext(runtime)),
        })
        // Kept in memory: a flood never lets the chat fall asleep and forget it.
        const isTooFast = makeRequestLimit()

        const services = yield* Layer.build(
          ChatRoom.layer({ lifetime, ...(dateTimes && { dateTimes }) }).pipe(
            Layer.provide([
              Layer.succeed(ChatHost, host),
              Layer.succeed(AllChats, allChats),
              Layer.succeed(Inboxes, inboxes),
              Layer.succeed(Phones, phones),
              ChatFiles.layer(files),
              inDatabase,
              SqliteClient.layer({ storage: state.raw.storage }),
            ]),
          ),
        )
        const room = Context.get(services, ChatRoom)

        return {
          open: room.open,
          lookAgain: () => room.lookAgain,
          play: (steps: ReadonlyArray<ChatStep>) =>
            Effect.forEach(
              steps,
              ([userId, step]) => {
                if (step._tag === "Photo") return room.addPhoto(userId, step.photo)
                if (step._tag === "Clip") return room.addClip(userId, step.clip)
                return room.handle(userId, step)
              },
              { discard: true },
            ).pipe(Effect.orDie),
          end: () => room.end,
          disconnect: (userId: UserId) =>
            Effect.gen(function* () {
              for (const socket of yield* socketsOf(userId)) {
                yield* socket
                  .close(ChatClose.signedOutElsewhere, "Sign in again")
                  .pipe(Effect.ignoreCause)
              }
            }).pipe(Effect.provideContext(runtime)),
          arrived: room.arrived,
          copyFor: room.copyFor,
          openPhoto: room.openPhoto,
          decideFile: room.decideFile,
          addPhoto: (userId: UserId, photo: NewChatPhoto) => whyNot(room.addPhoto(userId, photo)),
          addClip: (userId: UserId, clip: NewChatClip) => whyNot(room.addClip(userId, clip)),
          findClip: room.findClip,
          clipPart: room.clipPart,
          alarm: () => room.onAlarm,

          fetch: Effect.gen(function* () {
            const request = yield* HttpServerRequest.HttpServerRequest
            const userId = UserId.make(request.headers[USER_ID_HEADER] ?? "")
            if (yield* isTooFast(userId)) return HttpServerResponse.empty({ status: 429 })
            const [response, socket] = yield* Cloudflare.upgrade()
            yield* socket.setAttachment(UserId, userId).pipe(Effect.orDie)
            yield* room.enter(userId).pipe(
              Effect.flatMap((opened) => sendTo(socket, opened)),
              Effect.catchTag("ChatNotFound", () => endFor(socket)),
            )
            // A browser drops the connection unless its subprotocol is confirmed.
            return HttpServerResponse.setHeader(
              response,
              "sec-websocket-protocol",
              CHAT_SUBPROTOCOL,
            )
          }),

          webSocketMessage: Effect.fnUntraced(function* (socket, data) {
            const userId = yield* socket.getAttachment(UserId).pipe(Effect.orDie)
            if (yield* isTooFast(userId)) {
              return yield* socket.close(ChatClose.tooFast, "Too many requests")
            }
            const command = yield* Effect.option(decodeCommand(data))
            if (command._tag === "None") {
              return yield* socket.close(ChatClose.badCommand, "Unreadable command")
            }
            const asked = command.value
            const work =
              asked._tag === "Older"
                ? Effect.flatMap(room.older(userId, asked.before), (older) => sendTo(socket, older))
                : room.handle(userId, asked)
            yield* work.pipe(
              Effect.catchTags({
                ChatNotFound: () => endFor(socket),
                TooManyMessages: ({ id, retryAfter }) =>
                  sendTo(socket, { _tag: "SendRefused", id, retryAfter }),
              }),
            )
          }),
        }
      })
    }).pipe(
      Effect.provide([
        Cloudflare.D1.QueryDatabaseBinding,
        Cloudflare.Queues.WriteQueueBinding,
        Cloudflare.R2.ReadWriteBucketBinding,
      ]),
    ),
  ).pipe(Layer.provideMerge(Layer.merge(tactPerson, tactInbox)))

const because = (reason: ChatPhotoRefusal) => () => Effect.succeed(reason)

/** Turns the errors into the words that the app knows. */
const whyNot = (adding: ReturnType<ChatRoom["Service"]["addPhoto"]>) =>
  adding.pipe(
    Effect.as(null),
    Effect.catchTags({
      ChatNotFound: because("gone"),
      ChatPaused: because("notNow"),
      TooManyMessages: because("notNow"),
      TooManyFiles: because("tooManyToday"),
    }),
  )

/** A phone can be gone before its close arrives. That must not stop the others. */
const sendTo = (socket: Cloudflare.WebSocket, event: ChatEvent) =>
  socket.send(encodeEvent(event)).pipe(Effect.ignoreCause)

const endFor = (socket: Cloudflare.WebSocket) =>
  sendTo(socket, { _tag: "Ended" }).pipe(
    Effect.andThen(socket.close(ChatClose.ended, "Chat ended")),
    Effect.ignoreCause,
  )
