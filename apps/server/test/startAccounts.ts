import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { SqliteClient } from "@effect/sql-sqlite-node"
import {
  type AccountError,
  type ChatId,
  type LoginProof,
  type MessageId,
  PhoneNumber,
  type PhotoId,
  type UserId,
} from "@tact/api"
import { Clock, Context, Effect, Layer, Redacted, Ref } from "effect"
import { SqlClient } from "effect/sql"
import { TestClock } from "effect/testing"
import { Accounts } from "../src/accounts/Accounts.ts"
import { AuthDatabase, SignInSettings } from "../src/accounts/Auth.ts"
import { FaceChecks } from "../src/accounts/FaceChecks.ts"
import { Logins } from "../src/accounts/Logins.ts"
import { accountsLayer } from "../src/accounts/layer.ts"
import { PhoneCodes } from "../src/accounts/PhoneCodes.ts"
import { TextMessages, TextNotSent } from "../src/accounts/TextMessages.ts"
import { CleanUp } from "../src/CleanUp.ts"
import { ChatCopies } from "../src/chat/ChatCopies.ts"
import type { ChatStep, NewChat } from "../src/chat/ChatDirectory.ts"
import type { ChatCopy } from "../src/chat/ChatRoom.ts"
import { ChatsOf } from "../src/chat/ChatsOf.ts"
import { CopyFiles } from "../src/chat/CopyFiles.ts"
import { readCopyKeys } from "../src/chat/copyKeys.ts"
import { DemoAccount } from "../src/demo/DemoAccount.ts"
import { isTestToken } from "../src/dev/testProvider.ts"
import { testSqueeze } from "../src/dev/testSqueeze.ts"
import { Purse } from "../src/diamonds/Purse.ts"
import { Store } from "../src/diamonds/Store.ts"
import { AppErrors } from "../src/errors/AppErrors.ts"
import { Feeds } from "../src/feed/Feeds.ts"
import { Invites } from "../src/feed/Invites.ts"
import { Likes } from "../src/feed/Likes.ts"
import { Scores } from "../src/feed/Scores.ts"
import { SCORE_SINCE_CONSENT } from "../src/feed/score.ts"
import { Badges } from "../src/profiles/Badges.ts"
import { profilesLayer } from "../src/profiles/layer.ts"
import { PhotoCheck } from "../src/profiles/PhotoCheck.ts"
import { PhotoFiles, VIDEO_PART } from "../src/profiles/PhotoFiles.ts"
import { PhotoMatches } from "../src/profiles/PhotoMatches.ts"
import { Photos } from "../src/profiles/Photos.ts"
import { ProfileCopies } from "../src/profiles/ProfileCopies.ts"
import { Profiles } from "../src/profiles/Profiles.ts"
import { TakenDown } from "../src/profiles/TakenDown.ts"
import { Blocks } from "../src/safety/Blocks.ts"
import { Decisions } from "../src/safety/Decisions.ts"
import { KeptCopies } from "../src/safety/KeptCopies.ts"
import { KnownPeople } from "../src/safety/KnownPeople.ts"
import { LaterDecisions } from "../src/safety/LaterDecisions.ts"
import { LockedPeople } from "../src/safety/LockedPeople.ts"
import { safetyLayer } from "../src/safety/layer.ts"
import { MissedDates } from "../src/safety/MissedDates.ts"
import { Moderation } from "../src/safety/Moderation.ts"
import { Reports } from "../src/safety/Reports.ts"
import { copyFilesInMemory, TEST_COPY_KEYS } from "./copyFilesInMemory.ts"

const folder = new URL("../migrations/", import.meta.url)
const migrations = readdirSync(folder)
  .sort()
  .map((file) => readFileSync(new URL(file, folder), "utf8"))

/** A number that differs for each `n`. */
export const phoneOf = (n: number) => PhoneNumber.make(`+48${500_000_000 + n}`)

/** The accounts and profiles of the server, with a real database and texts that go nowhere. */
export const startAccounts = (
  settings: Omit<SignInSettings["Service"], "secret"> = {
    clientIds: { google: ["test"], apple: ["test"] },
    isTestToken,
  },
  withScores = false,
  store = Store.standIn,
  proofNeeded = false,
) =>
  Effect.gen(function* () {
    // Better Auth looks at the real clock, so the test clock starts there too.
    yield* TestClock.setTime(Date.now())
    const folder = yield* Effect.acquireRelease(
      Effect.sync(() => mkdtempSync(join(tmpdir(), "tact-"))),
      (path) => Effect.sync(() => rmSync(path, { recursive: true })),
    )
    const filename = join(folder, "test.db")
    const database = yield* Effect.acquireRelease(
      Effect.sync(() => new DatabaseSync(filename)),
      (open) => Effect.sync(() => open.close()),
    )
    for (const migration of migrations) database.exec(migration)

    const texts = yield* Ref.make<ReadonlyArray<{ to: PhoneNumber; text: string }>>([])
    const textsDown = yield* Ref.make(false)
    const pictures = new Map<string, Uint8Array>()
    const owners = new Map<PhotoId, string>()
    /** A picture is found by its id. The copy that a report has of it needs the report's too. */
    const keyOf = (owner: string, id: PhotoId) => {
      if (!owners.has(id)) owners.set(id, owner)
      return owners.get(id) === owner ? id : `${owner}/${id}`
    }
    const picturesDown = yield* Ref.make(false)
    const verdict = yield* Ref.make<"checking" | "shown" | "blurred" | "refused">("shown")
    /** What is stored stays, like in R2. */
    const putOnce = (key: string, bytes: Uint8Array) => {
      const stored = pictures.get(key)
      if (stored === undefined) pictures.set(key, bytes)
      return stored === undefined || Buffer.compare(stored, bytes) === 0
    }
    const unlessDown = <A>(work: () => A) =>
      Effect.flatMap(Ref.get(picturesDown), (down) =>
        down ? Effect.die("The pictures are out of reach") : Effect.sync(work),
      )
    const chatsDown = yield* Ref.make(false)
    const opened = new Map<ChatId, NewChat>()
    const played = new Map<ChatId, ReadonlyArray<ChatStep>>()
    const toldAbout: Array<ReadonlyArray<UserId | undefined>> = []
    const disconnected: Array<UserId> = []
    const profilesChanged: Array<UserId> = []
    const decidedInChat: Array<readonly [ChatId, MessageId, string]> = []
    const said = yield* Ref.make<ChatCopy>({ messages: [], dates: [] })
    const copyFiles = copyFilesInMemory()
    const copyKeys = yield* Effect.orDie(readCopyKeys(TEST_COPY_KEYS))
    const services = yield* Layer.build(
      CleanUp.layer.pipe(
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
            Purse.layer,
            AppErrors.layer,
            FaceChecks.layer({
              withoutCode: false,
              ourApps: { ids: ["ours"], development: false },
              proofNeeded,
            }),
            MissedDates.layer(),
            Scores.layer({ isOn: withScores, sinceConsent: SCORE_SINCE_CONSENT }),
            ChatCopies.layer(copyKeys),
            ProfileCopies.layer(copyKeys),
          ),
        ),
        Layer.provide([
          Layer.succeed(CopyFiles, copyFiles.service),
          store,
          Layer.succeed(ChatsOf, {
            open: (chat) =>
              Effect.gen(function* () {
                if (yield* Ref.get(chatsDown))
                  return yield* Effect.die("The chats are out of reach")
                opened.set(chat.id, chat)
                return { endsAt: (yield* Clock.currentTimeMillis) + 1000 }
              }),
            play: (id, steps) => Effect.sync(() => void played.set(id, steps)),
            endAll: () => Effect.sync(() => opened.clear()),
            lookAgain: (...who) => Effect.sync(() => void toldAbout.push(who)),
            copyBetween: () => Ref.get(said),
            arrived: () => Effect.void,
            loadPhoto: () => Effect.succeed(new Uint8Array([1])),
            loadClip: ({ length }) => Effect.succeed(new Uint8Array(length)),
            leave: () => Effect.void,
            profileChanged: (id) => Effect.sync(() => void profilesChanged.push(id)),
            disconnect: (id) => Effect.sync(() => void disconnected.push(id)),
            endLeftBehind: Effect.undefined,
            decideFile: (...what) =>
              Effect.flatMap(Ref.get(chatsDown), (down) =>
                down
                  ? Effect.die("The chats are out of reach")
                  : Effect.sync(() => void decidedInChat.push(what)),
              ),
          }),
          TakenDown.layer(testSqueeze).pipe(Layer.provide(SqliteClient.layer({ filename }))),
          Layer.succeed(PhotoCheck, {
            // Takes a moment, so that two uploads at once can meet here.
            look: () => Effect.andThen(Effect.yieldNow, Ref.get(verdict)),
            watch: () => Effect.andThen(Effect.yieldNow, Ref.get(verdict)),
            standIn: null,
          }),
          Layer.succeed(PhotoFiles, {
            put: (owner, id, jpeg) => unlessDown(() => putOnce(keyOf(owner, id), jpeg)),
            get: (owner, id) => unlessDown(() => pictures.get(keyOf(owner, id)) ?? null),
            has: (owner, id) => unlessDown(() => pictures.has(keyOf(owner, id))),
            putVideo: (owner, id, mp4) => unlessDown(() => putOnce(keyOf(owner, id), mp4)),
            getVideoPart: (owner, id, part) =>
              unlessDown(
                () =>
                  pictures
                    .get(keyOf(owner, id))
                    ?.slice(part * VIDEO_PART, (part + 1) * VIDEO_PART) ?? null,
              ),
            remove: (owner, ids) =>
              unlessDown(() => {
                for (const id of ids) pictures.delete(keyOf(owner, id))
              }),
          }),
        ]),
        Layer.provideMerge(accountsLayer),
        Layer.provide([
          Layer.succeed(AuthDatabase, database),
          Layer.succeed(SignInSettings, {
            secret: Redacted.make("a-secret-that-is-only-used-in-these-tests"),
            ...settings,
          }),
          Layer.succeed(TextMessages, {
            send: (to, text) =>
              Effect.gen(function* () {
                if (yield* Ref.get(textsDown)) return yield* new TextNotSent({ why: "test" })
                yield* Ref.update(texts, (all) => [...all, { to, text }])
              }),
          }),
        ]),
        Layer.provideMerge(SqliteClient.layer({ filename })),
      ),
    )
    const sql = Context.get(services, SqlClient.SqlClient)
    const accounts = Context.get(services, Accounts)
    const logins = Context.get(services, Logins)
    const codes = Context.get(services, PhoneCodes)

    const lastCode = Effect.map(Ref.get(texts), (all) => /\d{6}/.exec(all.at(-1)?.text ?? "")?.[0])
    const phoneProof = Effect.fnUntraced(function* (phone: PhoneNumber) {
      yield* codes.send(phone, "en", undefined)
      return { _tag: "Phone", phone, code: (yield* lastCode) ?? "" } satisfies LoginProof
    })
    const signInWith = (proof: LoginProof) =>
      Effect.gen(function* () {
        const { token, me } = yield* accounts.signIn(proof)
        const { sessionId } = yield* accounts.verify(token)
        return { token, me, userId: me.id, sessionId }
      }).pipe(Effect.catchTag("Unauthorized", Effect.die))
    const count = (table: string) =>
      sql`SELECT 1 FROM ${sql(table)}`.pipe(
        Effect.map((rows) => rows.length),
        Effect.orDie,
      )
    return {
      accounts,
      appErrors: Context.get(services, AppErrors),
      chatsDown,
      cleanUp: Context.get(services, CleanUp),
      blocks: Context.get(services, Blocks),
      badges: Context.get(services, Badges),
      codes,
      copies: Context.get(services, ChatCopies),
      copyFiles,
      kept: Context.get(services, KeptCopies),
      count,
      demo: Context.get(services, DemoAccount),
      faceChecks: Context.get(services, FaceChecks),
      feeds: Context.get(services, Feeds),
      lastCode,
      likes: Context.get(services, Likes),
      invites: Context.get(services, Invites),
      logins,
      opened,
      phoneProof,
      decisions: Context.get(services, Decisions),
      missedDates: Context.get(services, MissedDates),
      moderation: Context.get(services, Moderation),
      knownPeople: Context.get(services, KnownPeople),
      later: Context.get(services, LaterDecisions),
      lockedPeople: Context.get(services, LockedPeople),
      played,
      photos: Context.get(services, Photos),
      photoMatches: Context.get(services, PhotoMatches),
      purse: Context.get(services, Purse),
      profileCopies: Context.get(services, ProfileCopies),
      profiles: Context.get(services, Profiles),
      reports: Context.get(services, Reports),
      scores: Context.get(services, Scores),
      said,
      decidedInChat,
      disconnected,
      profilesChanged,
      toldAbout,
      pictures,
      picturesDown,
      verdict,
      signInWith,
      sql,
      texts,
      textsDown,
      now: Clock.currentTimeMillis,
    }
  })

export const reasonOf = <A, R>(effect: Effect.Effect<A, AccountError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.reason)
