import { ChatId, MessageId, type UserId } from "@tact/api"
import type { RuntimeContext } from "alchemy/RuntimeContext"
import { type Cause, Context, Effect, Layer, Schema } from "effect"
import { type More, moreIf, runAll } from "../runAll.ts"
import { ChatDirectory, type ChatStep, LEFT_AT_ONCE, type NewChat } from "./ChatDirectory.ts"
import { type ChatCopy, CLIP_PART, type CopiedMessage, type DecidedState } from "./ChatRoom.ts"

/** Cloudflare allows six connections at the same time. */
const AT_ONCE = { concurrency: 5, discard: true } as const

const isChatId = Schema.is(ChatId)
const isMessageId = Schema.is(MessageId)

/** What the address of a file in a chat says. */
const fileIn = (path: string) => {
  const url = new URL(path, "http://tact")
  const [, , chat, , id] = url.pathname.split("/")
  if (!isChatId(chat) || !isMessageId(id)) return null
  return { chat, id, key: url.searchParams.get("key") ?? "" }
}

/** Tells someone's chats and open apps that something about the account has changed. */
export class ChatsOf extends Context.Service<
  ChatsOf,
  {
    /** Opens a chat, or finds it when it is already open. */
    readonly open: (chat: NewChat) => Effect.Effect<{ readonly endsAt: number | null }>
    /** Does one step after the other in a chat. For the demo account. */
    readonly play: (id: ChatId, steps: ReadonlyArray<ChatStep>) => Effect.Effect<void>
    /** Ends every chat of someone at once, for both people. The account stays. */
    readonly endAll: (userId: UserId) => Effect.Effect<void>
    /**
     * After withdrawing the consent or giving it again. After blocking someone, only
     * the chat with that person has to know.
     */
    readonly lookAgain: (userId: UserId, only?: UserId) => Effect.Effect<void>
    /** After deleting the account: ends every chat, for both people. */
    readonly leave: (userId: UserId) => Effect.Effect<void>
    /** Someone's phone knows about the messages in their chats up to these. Never fails. */
    readonly arrived: (
      userId: UserId,
      chats: ReadonlyArray<{ readonly id: ChatId; readonly seq: number }>,
    ) => Effect.Effect<void>
    /** The newest messages between two people, for a report. Empty without a chat. */
    readonly copyBetween: (me: UserId, other: UserId) => Effect.Effect<ChatCopy>
    /** What the `path` of a photo in a copied message leads to, while the chat is there. */
    readonly loadPhoto: (path: string) => Effect.Effect<Uint8Array | null>
    /** The same for a voice message or a round video. */
    readonly loadClip: (
      clip: NonNullable<CopiedMessage["clip"]>,
    ) => Effect.Effect<Uint8Array | null>
    /** What a moderator decided about a photo or round video. Fails when the chat isn't reached. */
    readonly decideFile: (id: ChatId, file: MessageId, state: DecidedState) => Effect.Effect<void>
    /** Tells the open apps of someone that their own profile is different. Never fails. */
    readonly profileChanged: (userId: UserId) => Effect.Effect<void>
    /** Closes every live connection of someone. Phones that are still signed in connect again. */
    readonly disconnect: (userId: UserId) => Effect.Effect<void>
    /**
     * Ends the chats of deleted and closed accounts and of blocked people that could not be
     * reached at the time, and forgets the chats that ended long ago.
     */
    readonly endLeftBehind: Effect.Effect<More>
  }
>()("@tact/server/ChatsOf") {
  static readonly layer = <E1, E2, E3, E4, E5, E6>(objects: {
    readonly open: (
      chat: NewChat,
    ) => Effect.Effect<{ readonly endsAt: number | null }, E3, RuntimeContext>
    readonly play: (
      id: ChatId,
      steps: ReadonlyArray<ChatStep>,
    ) => Effect.Effect<void, E3, RuntimeContext>
    readonly end: (id: ChatId) => Effect.Effect<void, E1, RuntimeContext>
    readonly lookAgain: (id: ChatId) => Effect.Effect<void, E1, RuntimeContext>
    readonly arrived: (
      id: ChatId,
      who: UserId,
      seq: number,
    ) => Effect.Effect<void, E1, RuntimeContext>
    readonly copyFor: (id: ChatId, reader: UserId) => Effect.Effect<ChatCopy, E4, RuntimeContext>
    readonly openPhoto: (
      id: ChatId,
      photo: MessageId,
      key: string,
    ) => Effect.Effect<Uint8Array | null, E5, RuntimeContext>
    readonly clipPart: (
      id: ChatId,
      clip: MessageId,
      key: string,
      part: number,
    ) => Effect.Effect<Uint8Array | null, E6, RuntimeContext>
    readonly decideFile: (
      id: ChatId,
      file: MessageId,
      state: DecidedState,
    ) => Effect.Effect<void, E3, RuntimeContext>
    readonly forget: (id: UserId) => Effect.Effect<void, E2, RuntimeContext>
    readonly disconnect: (id: ChatId, who: UserId) => Effect.Effect<void, E1, RuntimeContext>
    readonly profileChanged: (who: UserId) => Effect.Effect<void, E2, RuntimeContext>
    readonly disconnectInbox: (who: UserId) => Effect.Effect<void, E2, RuntimeContext>
  }) =>
    Layer.effect(
      ChatsOf,
      Effect.gen(function* () {
        const directory = yield* ChatDirectory
        const runtime = yield* Effect.context<RuntimeContext>()

        /**
         * The change itself is already made. One chat that can't be reached must not
         * turn it into an error: it finds out when someone opens it.
         */
        const tell = <E>(work: Effect.Effect<void, E, RuntimeContext>) =>
          work.pipe(
            Effect.timeout("5 seconds"),
            Effect.sandbox,
            Effect.retry({ times: 2 }),
            Effect.as(true),
            Effect.catch((cause: Cause.Cause<unknown>) =>
              Effect.as(Effect.logError("A chat was not told", cause), false),
            ),
            Effect.provideContext(runtime),
          )

        const lookAgain = Effect.fn("ChatsOf.lookAgain")(function* (userId: UserId, only?: UserId) {
          const ids = yield* directory.idsFor(userId, only)
          yield* Effect.forEach(ids, (id) => tell(objects.lookAgain(id)), AT_ONCE)
        })

        return ChatsOf.of({
          lookAgain,
          open: (chat) =>
            objects
              .open(chat)
              .pipe(Effect.timeout("10 seconds"), Effect.orDie, Effect.provideContext(runtime)),
          play: (id, steps) =>
            objects
              .play(id, steps)
              .pipe(Effect.timeout("10 seconds"), Effect.orDie, Effect.provideContext(runtime)),
          endAll: Effect.fn("ChatsOf.endAll")(function* (userId) {
            const ids = yield* directory.idsFor(userId)
            yield* Effect.forEach(ids, (id) => tell(objects.end(id)), AT_ONCE)
          }),
          arrived: Effect.fn("ChatsOf.arrived")(function* (userId, chats) {
            yield* Effect.forEach(
              chats,
              ({ id, seq }) => tell(objects.arrived(id, userId, seq)),
              AT_ONCE,
            )
          }),
          copyBetween: Effect.fn("ChatsOf.copyBetween")(function* (me, other) {
            const ids = yield* directory.idsFor(me, other)
            const copies = yield* Effect.forEach(ids, (id) =>
              objects
                .copyFor(id, me)
                .pipe(Effect.timeout("5 seconds"), Effect.retry({ times: 2 }), Effect.orDie),
            )
            return {
              messages: copies.flatMap(({ messages }) => messages),
              dates: copies.flatMap(({ dates }) => dates),
            }
          }, Effect.provideContext(runtime)),
          loadPhoto: Effect.fn("ChatsOf.loadPhoto")(function* (path) {
            const file = fileIn(path)
            if (file === null) return null
            return yield* objects
              .openPhoto(file.chat, file.id, file.key)
              .pipe(Effect.timeout("10 seconds"), Effect.orDie)
          }, Effect.provideContext(runtime)),
          loadClip: Effect.fn("ChatsOf.loadClip")(function* ({ path, length }) {
            const file = fileIn(path)
            if (file === null) return null
            const bytes = new Uint8Array(length)
            for (let start = 0; start < length; start += CLIP_PART) {
              const part = yield* objects
                .clipPart(file.chat, file.id, file.key, start / CLIP_PART)
                .pipe(Effect.timeout("10 seconds"), Effect.orDie)
              if (part === null) return null
              bytes.set(part, start)
            }
            return bytes
          }, Effect.provideContext(runtime)),
          decideFile: (id, file, state) =>
            objects
              .decideFile(id, file, state)
              .pipe(Effect.timeout("10 seconds"), Effect.orDie, Effect.provideContext(runtime)),
          leave: Effect.fn("ChatsOf.leave")(function* (userId) {
            yield* lookAgain(userId)
            yield* tell(objects.forget(userId))
          }),
          profileChanged: (userId) => Effect.asVoid(tell(objects.profileChanged(userId))),
          disconnect: Effect.fn("ChatsOf.disconnect")(function* (userId) {
            const ids = yield* directory.idsFor(userId)
            yield* tell(objects.disconnectInbox(userId))
            yield* Effect.forEach(ids, (id) => tell(objects.disconnect(id, userId)), AT_ONCE)
          }),
          endLeftBehind: Effect.gen(function* () {
            const ids = yield* directory.leftBehind
            const end = (id: ChatId) =>
              Effect.gen(function* () {
                if (!(yield* tell(objects.lookAgain(id))))
                  return yield* Effect.die("A chat is left")
                // A chat takes itself off the list. This is for one that never opened.
                yield* directory.remove(id)
              })
            yield* runAll([runAll(ids.map(end), AT_ONCE), directory.forgetOld])
            return moreIf(ids.length === LEFT_AT_ONCE)
          }).pipe(Effect.withSpan("ChatsOf.endLeftBehind")),
        })
      }),
    )
}
