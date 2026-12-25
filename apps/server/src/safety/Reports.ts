import {
  ageOn,
  captionAt,
  PhotoId,
  type ReportedPage,
  type ReportId,
  type ReportReason,
  type UserId,
} from "@tact/api"
import type { CopiedPage, ProfileCopy } from "@tact/api/moderation"
import { Clock, Context, Effect, Layer, Schema, Struct } from "effect"
import { SqlClient } from "effect/sql"
import type { ChatCopy, CopiedMessage } from "../chat/ChatRoom.ts"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { dayInCountry } from "../country.ts"
import { PhotoFiles } from "../profiles/PhotoFiles.ts"
import { Photos, type ProfileFile } from "../profiles/Photos.ts"
import { DetailsRow, detailsOf } from "../profiles/Profiles.ts"
import { newReportId } from "../region.ts"
import { Blocks } from "./Blocks.ts"

const decodeProfiles = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ ...DetailsRow.fields, name: Schema.String })),
)

export interface NewReport {
  readonly about: UserId
  readonly reason: ReportReason
  readonly note: string
  /** What they were looking at. */
  readonly page?: ReportedPage
}

/** The database refuses a row of 2 MB. The rest of the row has to fit too. */
const MAX_MESSAGES_BYTES = 1_000_000

const bytes = new TextEncoder()

/** The newest messages that fit, still in the order they were sent. */
const newestThatFit = (messages: ReadonlyArray<CopiedMessage>) => {
  let left = MAX_MESSAGES_BYTES
  const before = messages.findLastIndex((message) => {
    left -= bytes.encode(JSON.stringify(message)).length + 1
    return left < 0
  })
  return messages.slice(before + 1)
}

/** Stands for a moderator where the sender of a report would be. */
const BY_MODERATOR = "moderator"

/** What people tell us about others. */
export class Reports extends Context.Service<
  Reports,
  {
    /**
     * Keeps a copy of the profile and of the chat, and then blocks the person. Sent
     * again, it changes nothing about a report that is still open. After the chat has ended there
     * are no messages to copy, but the report still counts.
     */
    readonly add: (me: UserId, report: NewReport) => Effect.Effect<void>
    /**
     * A moderator's own report. It has the whole profile, also what nobody else sees, and
     * these messages of theirs. Fails when one of the pictures can't be copied.
     */
    readonly keepProfile: (
      about: UserId,
      messages: ReadonlyArray<CopiedMessage>,
    ) => Effect.Effect<void>
    /** The profile as it is now. Undefined for a deleted or unfinished account. */
    readonly look: (about: UserId) => Effect.Effect<ProfileCopy | undefined>
  }
>()("@tact/server/Reports") {
  static readonly layer = Layer.effect(
    Reports,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const chatsOf = yield* ChatsOf
      const blocks = yield* Blocks
      const photos = yield* Photos
      const files = yield* PhotoFiles

      const look = Effect.fn("Reports.look")(function* (about: UserId) {
        const [row] = yield* sql`
          SELECT * FROM profiles
          WHERE user_id = ${about} AND name IS NOT NULL AND sex IS NOT NULL`.pipe(
          Effect.flatMap(decodeProfiles),
          Effect.orDie,
        )
        if (row === undefined) return undefined
        return {
          name: row.name,
          age: ageOn(dayInCountry(yield* Clock.currentTimeMillis), row.birth_date),
          // Who they want to meet is nobody's business, and no case needs it.
          details: Struct.pick(detailsOf(row), [
            "hereFor",
            "line",
            "tastes",
            "languages",
            "drinking",
            "height",
          ]),
        }
      })

      const isMadeUp = (about: UserId) =>
        sql`SELECT 1 FROM profiles WHERE user_id = ${about} AND demo = 1`.pipe(
          Effect.map((rows) => rows.length > 0),
          Effect.orDie,
        )

      /** The pictures are only an addition. Without one of them, the report still counts. */
      const orWithout = (copying: Effect.Effect<void>) =>
        Effect.catchCause(copying, (cause) =>
          Effect.logError("A picture was not copied to a report", cause),
        )

      const copyFile = Effect.fnUntraced(function* (report: ReportId, message: CopiedMessage) {
        if (message.photo === null && message.clip === null) return
        // A message's id is as random as a photo's, so they never meet.
        const id = PhotoId.make(message.id)
        const jpeg = message.photo && (yield* chatsOf.loadPhoto(message.photo.path))
        if (jpeg !== null) yield* files.put(report, id, jpeg)
        const mp4 = message.clip && (yield* chatsOf.loadClip(message.clip))
        if (mp4 !== null) yield* files.putVideo(report, id, mp4)
      })

      const copyPage = Effect.fnUntraced(function* (about: UserId, open: ReportedPage) {
        if (open.page !== "video") return { open, caption: null }
        const video = yield* photos.videoFor(about, "others")
        const caption =
          video?.id === open.video ? (captionAt(video.captions, open.second)?.text ?? null) : null
        return { open, caption }
      })

      const store = Effect.fnUntraced(function* (
        from: UserId | typeof BY_MODERATOR,
        { about, reason, note }: NewReport,
        profile: ProfileCopy,
        copy: ChatCopy,
        shown: ReadonlyArray<ProfileFile>,
        page: CopiedPage | null = null,
      ) {
        const { dates } = copy
        const messages = newestThatFit(copy.messages)
        const id = newReportId()
        const now = yield* Clock.currentTimeMillis
        // The row comes first. Pictures without one would never be deleted.
        const added = yield* sql`
          INSERT INTO reports
            (id, from_id, about_id, reason, note, reported_at, profile, messages, dates, files, page)
          VALUES (${id}, ${from}, ${about}, ${reason}, ${note.trim()}, ${now},
            ${JSON.stringify(profile)}, ${JSON.stringify(messages)}, ${JSON.stringify(dates)},
            ${JSON.stringify(shown)}, ${page && JSON.stringify(page)})
          ON CONFLICT DO NOTHING RETURNING id`.pipe(Effect.orDie)
        if (added.length === 0) return
        const copying = photos.copyTo(id, about, shown)
        // The newest first, in case that there is no time for all. They can be large, so few at once.
        const copyMessages = (copyOne: (message: CopiedMessage) => Effect.Effect<void>) =>
          Effect.forEach(messages.toReversed(), copyOne, { concurrency: 2, discard: true })
        if (from === BY_MODERATOR) {
          // This one is kept for the pictures. Closed so long ago, it doesn't stand in the way
          // of the next try, and the next clean-up deletes the pictures and then the row.
          return yield* copying.pipe(
            Effect.andThen(copyMessages((message) => copyFile(id, message))),
            Effect.onError(() =>
              Effect.orDie(sql`UPDATE reports SET closed_at = 0 WHERE id = ${id}`),
            ),
          )
        }
        yield* orWithout(copying)
        yield* copyMessages((message) => orWithout(copyFile(id, message)))
      })

      return Reports.of({
        look,
        add: Effect.fn("Reports.add")(function* (me, report) {
          const { about } = report
          if (!(yield* blocks.haveMet(me, about))) return
          // Store reviewers try this button. Moderators have nothing to decide about those.
          const profile = (yield* isMadeUp(about)) ? undefined : yield* look(about)
          if (profile !== undefined) {
            // Before blocking, which deletes the chat. If it can't be read, the whole
            // report fails, and the app asks to send it again.
            const chat = yield* chatsOf.copyBetween(me, about)
            const all = yield* photos.filesOf(about)
            const shown = all.filter(({ state }) => state === "shown" || state === "blurred")
            const page = report.page ? yield* copyPage(about, report.page) : null
            yield* store(me, report, profile, chat, shown, page)
          }
          yield* blocks.add(me, about)
          // Blocking has ended the chat, and once is enough.
          yield* sql`
            DELETE FROM ended_chats WHERE user_id = ${me} AND other_id = ${about}`.pipe(
            Effect.orDie,
          )
        }),
        keepProfile: Effect.fn("Reports.keepProfile")(function* (about, messages) {
          const profile = yield* look(about)
          if (profile === undefined) return
          const report = { about, reason: "under18", note: "" } as const
          yield* store(
            BY_MODERATOR,
            report,
            profile,
            { messages, dates: [] },
            yield* photos.filesOf(about),
          )
        }),
      })
    }),
  )
}
