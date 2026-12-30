import {
  DateId,
  type LoginProof,
  MATCHING_CONSENT,
  MessageId,
  PhotoId,
  PICKS_FOR_BADGE,
  type ProfileDetails,
  UserId,
  WantsToMeet,
} from "@tact/api"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient } from "effect/sql"
import { SignInSettings } from "../accounts/Auth.ts"
import type { ChatStep } from "../chat/ChatDirectory.ts"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { COUNTRY } from "../country.ts"
import { Purse } from "../diamonds/Purse.ts"
import { PhotoFiles } from "../profiles/PhotoFiles.ts"
import { newChatId } from "../region.ts"
import { demoPhotos, demoVoices } from "./demoChatFiles.ts"
import {
  DEMO_CHATS,
  DEMO_PEOPLE,
  type DemoChat,
  type DemoPerson,
  JOINED,
  LIKING,
  REVIEWER,
  squareFor,
} from "./demoPeople.ts"
import { demoBlurs, demoPictures } from "./demoPictures.ts"

/** Everyone, so that no filter in the app leaves the feed empty by surprise. */
const EVERYONE: ProfileDetails["wantsToMeet"] = ["woman", "man", "non-binary"]
const encodeWants = Schema.encodeSync(Schema.fromJsonString(WantsToMeet))

const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: UserId })))

type Someone = DemoPerson & { readonly id: UserId }

const profileRow = (person: Someone, now: number) => ({
  user_id: person.id,
  demo: 1,
  country: COUNTRY,
  created_at: now,
  set_up_at: now,
  last_active_at: person.online ? now : now - Duration.toMillis("2 hours"),
  name: person.name,
  birth_date: person.born,
  sex: person.sex,
  wants_to_meet: encodeWants(EVERYONE),
  look: person.look,
  line: person.line,
  tastes: JSON.stringify(person.tastes),
  languages: JSON.stringify(person.languages),
  here_for: person.hereFor,
  drinking: person.drinking,
  height: person.height,
  shows_sign: person.showsSign ? 1 : 0,
  hidden_badges: JSON.stringify(person.hiddenBadges),
  seen_by: person.seenBy,
  min_age: 18,
  max_age: 60,
  max_distance: 50,
  square_north: squareFor(person)?.north ?? null,
  square_east: squareFor(person)?.east ?? null,
})

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))

/** Enough to send a few notes, also while the shop is closed. */
const FREE_DIAMONDS = 5

/** At five in the afternoon, UTC. That is the early evening in Warsaw. */
const inDays = (days: number, now: number) => new Date(now).setUTCHours(24 * days + 17, 0, 0, 0)

/** What happens in a chat before the reviewers see it. */
const stepsOf = (chat: DemoChat, me: UserId, now: number): ReadonlyArray<ChatStep> => {
  const idOf = { me, them: chat.with.id }
  const { asksOut } = chat
  return [
    ...chat.says.flatMap(([who, said]): ReadonlyArray<ChatStep> => {
      const id = MessageId.make(crypto.randomUUID())
      const from = idOf[who]
      if (typeof said === "string") return [[from, { _tag: "Send", id, text: said }]]
      if ("photo" in said) {
        const { jpeg, width, height, blur } = demoPhotos[said.photo]
        const photo = { id, jpeg: bytesOf(jpeg), width, height, blur, state: "shown" } as const
        return [[from, { _tag: "Photo", photo }]]
      }
      const { mp4, words, seconds, bars } = demoVoices[said.voice]
      const clip = {
        id,
        kind: "voice",
        state: "shown",
        seconds,
        bars,
        blur: null,
        bytes: bytesOf(mp4),
      } as const
      return [
        [from, { _tag: "Clip", clip }],
        [from, { _tag: "Words", id, words }],
      ]
    }),
    [chat.with.id, { _tag: "Read", seq: chat.says.length }],
    ...(chat.read ? [[me, { _tag: "Read", seq: chat.says.length }] satisfies ChatStep] : []),
    ...chat.keptBy.map((who): ChatStep => [idOf[who], { _tag: "Keep", keep: true }]),
    ...(asksOut
      ? [
          [
            chat.with.id,
            {
              _tag: "AskForDate",
              id: DateId.make(crypto.randomUUID()),
              startsAt: inDays(asksOut.inDays, now),
              times: [inDays(asksOut.inDays, now)],
              idea: asksOut.idea,
              place: asksOut.place,
              spot: null,
              insteadOf: null,
            },
          ] satisfies ChatStep,
        ]
      : []),
    ...(chat.goodbye
      ? [[chat.with.id, { _tag: "Goodbye", line: chat.goodbye }] satisfies ChatStep]
      : []),
  ]
}

/**
 * The account for the people at Apple and Google who try the app before it is in their
 * stores. It meets made-up people only, and real people never see any of them.
 */
export class DemoAccount extends Context.Service<
  DemoAccount,
  {
    /** Whether someone just signed in with the reviewers' number. */
    readonly isReviewer: (proof: LoginProof) => boolean
    /**
     * Makes this the demo account and puts it back to how a reviewer should find it:
     * a finished profile, people who like it, and chats in every state.
     */
    readonly prepare: (id: UserId) => Effect.Effect<void>
  }
>()("@tact/server/DemoAccount") {
  static readonly layer = Layer.effect(
    DemoAccount,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const { reviewer } = yield* SignInSettings
      const chatsOf = yield* ChatsOf
      const files = yield* PhotoFiles
      const purse = yield* Purse

      // All rows of a table go in one question. Cloudflare's free plan allows only
      // fifty of them while answering a phone.
      const eachOf = (rows: ReadonlyArray<object>) => sql`json_each(${JSON.stringify(rows)})`

      /** Adds rows that belong to one person each, or changes them to this. */
      const put = (table: string, rows: ReadonlyArray<Readonly<Record<string, unknown>>>) => {
        const columns = Object.keys(rows[0] ?? {})
        const list = (each: (column: string) => string) => sql.literal(columns.map(each).join(", "))
        return sql`
          INSERT INTO ${sql(table)} (${list((column) => column)})
          SELECT ${list((column) => `value->>'${column}'`)} FROM ${eachOf(rows)} WHERE true
          ON CONFLICT (user_id) DO UPDATE SET ${list((column) => `${column} = excluded.${column}`)}`
      }

      const addMissingPictures = Effect.fnUntraced(function* (
        everyone: ReadonlyArray<Someone>,
        now: number,
      ) {
        const missing = yield* sql`
          SELECT value->>'id' AS id FROM ${eachOf(everyone.map(({ id }) => ({ id })))}
          WHERE NOT EXISTS (SELECT 1 FROM photos WHERE user_id = value->>'id'
            AND kind = 'photo' AND state = 'shown')`.pipe(Effect.flatMap(decodeIds))
        const added = missing.flatMap(({ id }) => {
          const person = everyone.find((each) => each.id === id)
          return person ? [{ id: PhotoId.make(crypto.randomUUID()), person }] : []
        })
        if (added.length === 0) return
        // Hidden until the picture is really there.
        yield* sql`
          INSERT INTO photos (id, user_id, place, state, added_at, blur)
          SELECT value->>'id', value->>'user_id', 0, 'checking', ${now}, value->>'blur'
          FROM ${eachOf(
            added.map(({ id, person }) => ({
              id,
              user_id: person.id,
              blur: demoBlurs[person.picture],
            })),
          )}`
        yield* Effect.forEach(
          added,
          ({ id, person }) => {
            const jpeg = bytesOf(demoPictures[person.picture])
            return files.put(person.id, id, jpeg)
          },
          { concurrency: 5, discard: true },
        )
        yield* sql`
          UPDATE photos SET state = 'shown'
          WHERE id IN (SELECT value->>'id' FROM ${eachOf(added.map(({ id }) => ({ id })))})`
      })

      const setUp = Effect.fnUntraced(function* (everyone: ReadonlyArray<Someone>, now: number) {
        const at = new Date(now).toISOString()
        // Those without a login of their own. Nobody can sign in as one of them.
        yield* sql`
          INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
          SELECT value->>'id', '', value->>'id' || '@not-used.invalid', 0, ${at}, ${at}
          FROM ${eachOf(everyone.map(({ id }) => ({ id })))} WHERE true
          ON CONFLICT ("id") DO NOTHING`
        yield* put(
          "profiles",
          everyone.map((person) => profileRow(person, now)),
        )
        yield* put(
          "face_checks",
          everyone.map(({ id }) => ({
            user_id: id,
            passed_at: now,
            passed_with: "Demo",
            asked_again_at: null,
          })),
        )
        yield* sql`
          INSERT INTO consents (user_id, about, version, language, given_at)
          SELECT value->>'id', 'matching', ${MATCHING_CONSENT.version}, 'en', ${now}
          FROM ${eachOf(everyone.map(({ id }) => ({ id })))}
          WHERE NOT EXISTS (SELECT 1 FROM consents WHERE user_id = value->>'id'
            AND about = 'matching' AND withdrawn_at IS NULL)`
        // As if they came from people who have left since then.
        const badges = everyone.flatMap(({ id, badges }) =>
          badges.flatMap((badge) => Array.from({ length: PICKS_FOR_BADGE }, () => ({ id, badge }))),
        )
        yield* sql`
          DELETE FROM badge_picks
          WHERE receiver_id IN (SELECT value->>'id' FROM ${eachOf(everyone.map(({ id }) => ({ id })))})`
        yield* sql`
          INSERT INTO badge_picks (receiver_id, badge, counts_from)
          SELECT value->>'id', value->>'badge', ${now} FROM ${eachOf(badges)}`
        yield* addMissingPictures(everyone, now)
      })

      const openChats = Effect.fnUntraced(function* (me: Someone, now: number) {
        const chats = DEMO_CHATS.map((chat) => ({ ...chat, id: newChatId() }))
        // They have met, so they are not in the feed as well.
        const matches = chats.map((chat) => {
          const [a, b] = me.id < chat.with.id ? [me.id, chat.with.id] : [chat.with.id, me.id]
          return { a, b, chat: chat.id }
        })
        yield* sql`
          INSERT INTO matches (person_a, person_b, chat_id, matched_at, opened_at)
          SELECT value->>'a', value->>'b', value->>'chat', ${now}, ${now}
          FROM ${eachOf(matches)}`
        // One after the other, because the list of chats is in the order they were opened.
        for (const chat of chats) {
          const { id, name } = chat.with
          yield* chatsOf
            .open({
              id: chat.id,
              people: [
                { id: me.id, name: me.name },
                { id, name },
              ],
              ...(chat.note && {
                note: { id: MessageId.make(crypto.randomUUID()), from: id, text: chat.note },
              }),
              ...(chat.endsIn && { lifetime: Duration.toMillis(Duration.hours(chat.endsIn)) }),
            })
            .pipe(
              Effect.andThen(chatsOf.play(chat.id, stepsOf(chat, me.id, now))),
              // The rest of the app can still be tried without one of the chats.
              Effect.catchCause((cause) => Effect.logError("A demo chat is not ready", cause)),
            )
        }
      })

      return DemoAccount.of({
        isReviewer: (proof) => proof._tag === "Phone" && proof.phone === reviewer?.phone,
        prepare: Effect.fn("DemoAccount.prepare")(function* (id) {
          const now = yield* Clock.currentTimeMillis
          const me = { ...REVIEWER, id }
          yield* setUp([me, ...DEMO_PEOPLE], now)

          yield* chatsOf.endAll(id)
          yield* sql`DELETE FROM matches WHERE person_a = ${id} OR person_b = ${id}`
          yield* sql`DELETE FROM likes WHERE from_id = ${id} OR to_id = ${id}`
          yield* sql`DELETE FROM feed WHERE user_id = ${id}`
          yield* sql`DELETE FROM ended_chats WHERE user_id = ${id} OR other_id = ${id}`
          // Reviewers try blocking. Without this the next one would miss that person's chat.
          yield* sql`DELETE FROM blocks WHERE user_id = ${id} OR blocked_id = ${id}`
          yield* sql`
            INSERT INTO likes (from_id, to_id, liked_at)
            SELECT value->>'id', ${id}, ${now}
            FROM ${eachOf([...LIKING, JOINED].map(({ id }) => ({ id })))}`
          yield* sql`
            INSERT INTO invited (user_id, inviter_id, joined_at, answer, answered_at)
            VALUES (${JOINED.id}, ${id}, ${now}, 'hello', ${now})
            ON CONFLICT (user_id, inviter_id) DO UPDATE SET
              answer = excluded.answer, answered_at = excluded.answered_at`
          yield* purse.startWith(id, FREE_DIAMONDS)
          yield* openChats(me, now)
        }, Effect.orDie),
      })
    }),
  )
}
