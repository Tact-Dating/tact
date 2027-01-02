import {
  APPEAL_WITHIN,
  ChatClip,
  ChatId,
  DecisionId,
  Message,
  MessageId,
  PhotoId,
  type PhotoState,
  ReportId,
  type ReportReason,
  UserId,
} from "@tact/api"
import {
  type Case,
  type CaseReport,
  CopiedDate,
  CopiedPage,
  type KnownPerson,
  LOG_PAGE,
  LogEntry,
  NothingToDecide,
  PastDecision,
  ProfileCopy,
  type Queue,
  type ShownFile,
  WaitingAppeal,
  WaitingCase,
  WaitingPhoto,
} from "@tact/api/moderation"
import { Clock, Context, Duration, Effect, Layer, Schema } from "effect"
import { SqlClient, type SqlConnection, type Statement } from "effect/sql"
import { Accounts } from "../accounts/Accounts.ts"
import { Logins } from "../accounts/Logins.ts"
import { ChatsOf } from "../chat/ChatsOf.ts"
import { OPINIONS_STAY } from "../profiles/AiOpinions.ts"
import { PhotoFiles } from "../profiles/PhotoFiles.ts"
import {
  FILE_COLUMNS,
  Photos,
  ProfileFile,
  ProfileFileRow,
  type Viewer,
} from "../profiles/Photos.ts"
import { FINGERPRINTS_STAY, TakenDown } from "../profiles/TakenDown.ts"
import { type More, moreIf, runAll } from "../runAll.ts"
import { CancelledDates, inOrder } from "./decisionRow.ts"
import { KnownPeople } from "./KnownPeople.ts"
import { LateCancels } from "./LateCancels.ts"
import { MissedDates } from "./MissedDates.ts"
import { openAgainWith } from "./openAgain.ts"
import { Reports } from "./Reports.ts"
import { writeDownWith } from "./writeDown.ts"

/** The privacy policy promises both. */
export const COPIES_STAY = Duration.days(90)
export const DECISIONS_STAY = Duration.days(3 * 365 + 1)

/** Why the copies of ended chats and of a profile stay, when the material is locked. */
export const HELD_BY_LOCK = "Locked for the police"

/** So long can someone still read that their account stays closed. */
export const REJECTED_ACCOUNT_STAYS = Duration.days(30)

/** How many the clean-up takes at once. */
const REPORTS_AT_ONCE = 100
const ACCOUNTS_AT_ONCE = 50

/** More would not fit on the page, and nobody decides so many at once. */
const QUEUE_SIZE = 200

const decodeCases = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ...WaitingCase.fields,
      reasons: Schema.fromJsonString(WaitingCase.fields.reasons),
    }),
  ),
)
const decodeAppeals = Schema.decodeUnknownEffect(Schema.Array(WaitingAppeal))
const decodePhotos = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      ...WaitingPhoto.fields,
      isVideo: Schema.BooleanFromBit,
      appeal: Schema.NullOr(Schema.fromJsonString(WaitingPhoto.fields.appeal)),
      chat: Schema.NullOr(
        Schema.fromJsonString(Schema.Struct({ endsAt: Schema.NullOr(Schema.Int) })),
      ),
    }),
  ),
)
/** A photo or round video from a chat, with the address for moderators. */
const decodeChatFiles = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      id: MessageId,
      chat_id: ChatId,
      user_id: UserId,
      message: Schema.fromJsonString(
        Schema.Struct({
          ...Message.fields,
          clip: Schema.NullOr(Schema.Struct({ ...ChatClip.fields, length: Schema.Int })),
        }),
      ),
    }),
  ),
)
const decodeLog = Schema.decodeUnknownEffect(Schema.Array(LogEntry))

const ReportRow = Schema.Struct({
  id: ReportId,
  reason: Schema.Literals(["threats", "sexual", "fake", "money", "under18", "other"]),
  note: Schema.String,
  from_id: UserId,
  reported_at: Schema.Int,
  closed_at: Schema.NullOr(Schema.Int),
  copies_deleted_at: Schema.NullOr(Schema.Int),
  profile: Schema.String,
  messages: Schema.String,
  dates: Schema.fromJsonString(Schema.Array(CopiedDate)),
  files: Schema.String,
  page: Schema.NullOr(Schema.fromJsonString(CopiedPage)),
})
const decodeReports = Schema.decodeUnknownEffect(Schema.Array(ReportRow))
const decodeProfile = Schema.decodeUnknownEffect(Schema.fromJsonString(ProfileCopy))
const decodeMessages = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Message)))
const decodeFiles = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(ProfileFile)))

const DecisionRow = Schema.Struct({
  id: PastDecision.fields.id,
  measure: PastDecision.fields.measure,
  rule: PastDecision.fields.rule,
  note: Schema.String,
  decided_at: Schema.Int,
  decided_by: Schema.String,
  about_id: UserId,
  appeal_reason: Schema.NullOr(Schema.Literals(["notMe", "joke", "revenge", "other"])),
  appeal_note: Schema.NullOr(Schema.String),
  appealed_at: Schema.NullOr(Schema.Int),
  reversed: Schema.NullOr(Schema.BooleanFromBit),
  answered_by: Schema.NullOr(Schema.String),
  canAppeal: Schema.BooleanFromBit,
  isRemembered: Schema.BooleanFromBit,
  pause_left: Schema.NullOr(Schema.Int),
  cancelled: CancelledDates,
})
const decodeDecisions = Schema.decodeUnknownEffect(Schema.Array(DecisionRow))
const decodeSince = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ created_at: Schema.Int })),
)
const decodeAppealed = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: DecisionId })))
const decodeOwned = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ about: UserId, ...ProfileFileRow.fields })),
)
const decodeCopies = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ id: ReportId, files: Schema.String, messages: Schema.String })),
)
const isUserId = Schema.is(UserId)
const decodeIds = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ id: UserId })))

const pastDecisionOf = (row: typeof DecisionRow.Type): PastDecision => ({
  id: row.id,
  measure: row.measure,
  rule: row.rule,
  note: row.note,
  decidedAt: row.decided_at,
  decidedBy: row.decided_by,
  canAppeal: row.canAppeal,
  isRemembered: row.isRemembered,
  cancelled: inOrder(row.cancelled),
  appeal:
    row.appealed_at === null || row.appeal_reason === null
      ? null
      : {
          reason: row.appeal_reason,
          note: row.appeal_note ?? "",
          sentAt: row.appealed_at,
          reversed: row.reversed,
          answeredBy: row.answered_by,
        },
})

/** What a moderator does about someone. */
export interface NewDecision {
  readonly id: DecisionId
  readonly about: UserId
  readonly rule: ReportReason
  readonly note: string
}

/** The work of moderators. Each step writes down who did it. */
export class Moderation extends Context.Service<
  Moderation,
  {
    readonly queue: Effect.Effect<Omit<Queue, "locked">>
    readonly openCase: (by: string, about: UserId) => Effect.Effect<Case, NothingToDecide>
    readonly decideCase: (
      by: string,
      decision: NewDecision & {
        readonly reports: ReadonlyArray<ReportId>
        readonly measure: "warning" | "faceCheck" | "closed" | null
      },
    ) => Effect.Effect<void, NothingToDecide>
    /** Everyone with this phone number, email address or id who has a case. */
    readonly findPeople: (by: string, who: string) => Effect.Effect<ReadonlyArray<KnownPerson>>
    /** An appeal that came by email. From then on it waits like the others. */
    readonly writeDownAppeal: (
      by: string,
      id: DecisionId,
      note: string,
    ) => Effect.Effect<void, NothingToDecide>
    readonly decideAppeal: (
      by: string,
      id: DecisionId,
      reversed: boolean,
    ) => Effect.Effect<void, NothingToDecide>
    readonly openPhoto: (
      by: string,
      id: PhotoId,
    ) => Effect.Effect<
      { readonly about: UserId; readonly file: ShownFile; readonly isInChat: boolean },
      NothingToDecide
    >
    readonly decidePhoto: (
      by: string,
      photo: Omit<NewDecision, "id" | "about"> & {
        readonly decision: DecisionId
        readonly id: PhotoId
        readonly state: "shown" | "blurred" | "refused"
      },
    ) => Effect.Effect<void, NothingToDecide>
    /** Deletes the fingerprint. The same photo is then checked like any other. */
    readonly forgetPhoto: (by: string, decision: DecisionId) => Effect.Effect<void, NothingToDecide>
    readonly lockMaterial: (
      by: string,
      id: DecisionId,
      about: UserId,
    ) => Effect.Effect<void, NothingToDecide>
    /** The newest first. Without `opened`, it leaves out who only looked at a case or a photo. */
    readonly log: (
      before: number | null,
      which?: { readonly words?: string; readonly opened?: boolean },
    ) => Effect.Effect<ReadonlyArray<LogEntry>>
    /** Deletes what has been kept for as long as we promised, and no longer. */
    readonly cleanUp: Effect.Effect<More>
  }
>()("@tact/server/Moderation") {
  static readonly layer = Layer.effect(
    Moderation,
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient
      const accounts = yield* Accounts
      const logins = yield* Logins
      const chatsOf = yield* ChatsOf
      const photos = yield* Photos
      const files = yield* PhotoFiles
      const reports = yield* Reports
      const missedDates = yield* MissedDates
      const lateCancels = yield* LateCancels
      const people = yield* KnownPeople
      const takenDown = yield* TakenDown

      const writeDown = writeDownWith(sql)
      const openAgain = openAgainWith(sql, accounts, logins)

      const exists = (rows: Statement.Statement<SqlConnection.Row>) =>
        rows.pipe(
          Effect.map((found) => found.length > 0),
          Effect.orDie,
        )
      const isDecided = (id: DecisionId) => exists(sql`SELECT 1 FROM decisions WHERE id = ${id}`)
      const hasAccount = (id: UserId) => exists(sql`SELECT 1 FROM profiles WHERE user_id = ${id}`)
      const isLocked = (about: UserId) =>
        exists(sql`SELECT 1 FROM reports WHERE about_id = ${about} AND locked_at IS NOT NULL`)

      /** Sent twice, the first one counts. */
      const store = Effect.fnUntraced(function* (
        by: string,
        measure: PastDecision["measure"],
        { id, about, rule, note }: NewDecision,
        photo: PhotoId | null = null,
      ) {
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          INSERT INTO decisions (id, about_id, measure, rule, note, photo_id, decided_at, decided_by)
          VALUES (${id}, ${about}, ${measure}, ${rule}, ${note.trim()}, ${photo}, ${now}, ${by})
          ON CONFLICT (id) DO NOTHING`.pipe(Effect.orDie)
      })

      const closeAccount = Effect.fnUntraced(function* (about: UserId, id: DecisionId) {
        // Also when the person has left already. Otherwise that would be a way around it.
        yield* accounts.close(about, id)
        if (yield* hasAccount(about)) yield* chatsOf.lookAgain(about)
      })

      const shownFiles = (all: ReadonlyArray<ProfileFile>, viewer: Viewer) =>
        Effect.forEach(all, ({ length: _, ...file }) =>
          Effect.map(photos.pathFor(file, viewer), (path): ShownFile => ({ ...file, path })),
        )

      const reportOf = Effect.fnUntraced(function* (row: typeof ReportRow.Type) {
        const { id, reason, note, reported_at: reportedAt, closed_at: closedAt } = row
        const report = { id, reason, note, reportedAt, closedAt, from: row.from_id }
        if (row.copies_deleted_at !== null) return { ...report, copy: null }
        const messages = yield* decodeMessages(row.messages)
        const copy = {
          profile: yield* decodeProfile(row.profile),
          messages: yield* Effect.forEach(messages, (message) => {
            const { photo, clip } = message
            if (photo === null && clip === null) return Effect.succeed(message)
            const file = { id: PhotoId.make(message.id), isVideo: clip !== null }
            return Effect.map(photos.pathFor(file, id), (path) => ({
              ...message,
              photo: photo && { ...photo, path },
              clip: clip && { ...clip, path },
            }))
          }),
          dates: row.dates,
          files: yield* shownFiles(yield* decodeFiles(row.files), id),
          page: row.page,
        }
        return { ...report, copy } satisfies CaseReport
      }, Effect.orDie)

      const accountNow = Effect.fnUntraced(function* (about: UserId) {
        const profile = yield* reports.look(about)
        const [row] = yield* sql`SELECT created_at FROM profiles WHERE user_id = ${about}`.pipe(
          Effect.flatMap(decodeSince),
          Effect.orDie,
        )
        if (profile === undefined || row === undefined) return null
        const me = yield* accounts.look(about)
        return {
          profile,
          files: yield* shownFiles(yield* photos.filesOf(about), "moderator"),
          faceCheck: me.faceCheck.state,
          closed: me.decision?.measure === "closed",
          since: row.created_at,
        }
      })

      /**
       * On a row of `decisions`. The time counts from when the person read it. Whoever had deleted
       * the account reads it only when they try to sign in again.
       */
      const canAppeal = Effect.map(
        Clock.currentTimeMillis,
        (now) => sql`(appealed_at IS NULL AND measure NOT IN ('photo', 'chatPhoto')
          AND COALESCE(read_at, ${now}) > ${now - Duration.toMillis(APPEAL_WITHIN)})`,
      )

      const openCase = Effect.fn("Moderation.openCase")(function* (by: string, about: UserId) {
        // Someone nobody reported is none of a moderator's business.
        const decisions = yield* sql`
          SELECT *, ${yield* canAppeal} AS canAppeal,
            id IN (SELECT decision_id FROM fingerprints) AS isRemembered
          FROM decisions
          WHERE about_id = ${about} ORDER BY decided_at DESC`.pipe(
          Effect.flatMap(decodeDecisions),
          Effect.orDie,
        )
        const locked = yield* isLocked(about)
        const rows = yield* sql`
          SELECT * FROM reports WHERE about_id = ${about} AND locked_at IS NULL
            -- A copy for the police that is left from a mistake, or from a try that failed.
            AND from_id <> 'moderator'
          ORDER BY closed_at IS NOT NULL, reported_at DESC LIMIT 50`.pipe(
          Effect.flatMap(decodeReports),
          Effect.orDie,
        )
        const missed = yield* missedDates.factsAbout(about)
        const isCase = decisions.length > 0 || rows.length > 0 || missed.some(({ next }) => next)
        if (!isCase) return yield* new NothingToDecide()
        yield* writeDown(by, "openedCase", about)
        return {
          about,
          now: locked ? null : yield* accountNow(about),
          locked,
          reports: yield* Effect.forEach(rows, reportOf),
          decisions: decisions.map(pastDecisionOf),
          missed,
        }
      })

      const decideCase: Moderation["Service"]["decideCase"] = Effect.fn("Moderation.decideCase")(
        function* (by, { reports: ids, measure, ...decision }) {
          const { id, about } = decision
          const theirs = sql`about_id = ${about} AND closed_at IS NULL
            AND id IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`
          if (!(yield* exists(sql`SELECT 1 FROM reports WHERE ${theirs}`))) {
            // Sent again, because the page did not hear back.
            if (yield* isDecided(id)) return
            return yield* new NothingToDecide()
          }
          if (measure !== null) {
            yield* store(by, measure, decision)
            if (measure === "closed") yield* closeAccount(about, id)
            if (measure === "faceCheck" && (yield* hasAccount(about))) {
              yield* accounts.askForFaceCheck(about)
              yield* chatsOf.lookAgain(about)
            }
          }
          yield* writeDown(by, "decidedCase", about, measure ?? "nothing")
          // Last, so that a case that stopped halfway still waits for someone.
          const now = yield* Clock.currentTimeMillis
          yield* sql`
            UPDATE reports SET closed_at = ${now}, decision_id = ${measure === null ? null : id}
            WHERE ${theirs}`.pipe(Effect.orDie)
        },
      )

      const findPeople = Effect.fn("Moderation.findPeople")(function* (by: string, who: string) {
        const ids = isUserId(who) ? [who] : yield* logins.peopleWith(who)
        const found = yield* people.among(ids)
        for (const { id } of found) yield* writeDown(by, "searchedDecisions", id)
        return found
      })

      const writeDownAppeal = Effect.fn("Moderation.writeDownAppeal")(function* (
        by: string,
        id: DecisionId,
        note: string,
      ) {
        const now = yield* Clock.currentTimeMillis
        const [row] = yield* sql`
          UPDATE decisions SET appealed_at = ${now}, known_at = COALESCE(known_at, ${now}),
            appeal_reason = 'other', appeal_note = ${note.trim()},
            pause_left = IIF(paused_until > ${now}, paused_until - ${now}, pause_left),
            paused_until = NULL
          WHERE id = ${id} AND ${yield* canAppeal}
          RETURNING *, 0 AS canAppeal, 0 AS isRemembered`.pipe(
          Effect.flatMap(decodeDecisions),
          Effect.orDie,
        )
        if (row === undefined) return yield* new NothingToDecide()
        if (row.pause_left !== null) yield* chatsOf.lookAgain(row.about_id)
        yield* writeDown(by, "wroteDownAppeal", row.about_id)
      })

      const decideAppeal = Effect.fn("Moderation.decideAppeal")(function* (
        by: string,
        id: DecisionId,
        reversed: boolean,
      ) {
        const [row] = yield* sql`
          SELECT *, 0 AS canAppeal, 0 AS isRemembered FROM decisions
          WHERE id = ${id} AND appealed_at IS NOT NULL AND reversed IS NULL`.pipe(
          Effect.flatMap(decodeDecisions),
          Effect.orDie,
        )
        if (row === undefined) return yield* new NothingToDecide()
        const about = row.about_id
        if (reversed && row.measure === "closed") yield* openAgain(about, id)
        if (reversed && row.measure === "faceCheck" && (yield* hasAccount(about))) {
          yield* accounts.takeBackFaceCheck(about)
          yield* chatsOf.lookAgain(about)
        }
        if (reversed) {
          yield* sql`UPDATE missed_dates SET counts = 0 WHERE decision_id = ${id}`.pipe(
            Effect.orDie,
          )
        }
        yield* writeDown(by, "decidedAppeal", about, reversed ? "reversed" : "rejected")
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE decisions SET reversed = ${reversed ? 1 : 0}, answered_at = ${now},
            answered_by = ${by}, read_at = NULL, pause_left = IIF(${reversed ? 1 : 0}, NULL, pause_left)
          WHERE id = ${id}`.pipe(Effect.orDie)
      })

      /** A photo that waits, one that only the AI has decided about, or one of somebody with a case. */
      const photoToDecide = Effect.fnUntraced(function* (id: PhotoId) {
        const [photo] = yield* sql`
          SELECT user_id AS about, ${sql.literal(FILE_COLUMNS)} FROM photos
          WHERE id = ${id} AND (state IN ('checking', 'asked')
              OR EXISTS (SELECT 1 FROM ai_opinions WHERE photo_id = photos.id AND person IS NULL)
              OR EXISTS (SELECT 1 FROM reports WHERE about_id = photos.user_id)
              OR EXISTS (SELECT 1 FROM decisions WHERE about_id = photos.user_id))
            AND NOT EXISTS (SELECT 1 FROM reports
              WHERE about_id = photos.user_id AND locked_at IS NOT NULL)`.pipe(
          Effect.flatMap(decodeOwned),
          Effect.orDie,
        )
        return photo ?? (yield* new NothingToDecide())
      })

      const chatFiles = (which: Statement.Fragment) =>
        sql`SELECT id, chat_id, user_id, message FROM chat_files WHERE ${which}`.pipe(
          Effect.flatMap(decodeChatFiles),
          Effect.orDie,
        )

      const decideChatFile = Effect.fnUntraced(function* (
        by: string,
        {
          id,
          chat_id: chat,
          user_id: about,
          message,
        }: Effect.Success<ReturnType<typeof chatFiles>>[number],
        { decision, state, rule, note }: Parameters<Moderation["Service"]["decidePhoto"]>[1],
      ) {
        // While it is still there.
        const jpeg =
          state === "refused" && message.photo !== null
            ? yield* chatsOf.loadPhoto(message.photo.path)
            : null
        // Whatever fails, the page sends it again, and the row is still there.
        yield* chatsOf.decideFile(chat, id, state)
        if (state === "refused") {
          yield* store(by, "chatPhoto", { id: decision, about, rule, note }, PhotoId.make(id))
          if (jpeg !== null) yield* takenDown.remember(decision, jpeg)
          yield* chatsOf.profileChanged(about)
        }
        yield* writeDown(by, "decidedPhoto", about, state)
        yield* sql`DELETE FROM chat_files WHERE id = ${id}`.pipe(Effect.orDie)
      })

      /** The second look at a photo, and the last one. It answers the first decision. */
      const answerPhotoAppeal = Effect.fnUntraced(function* (
        by: string,
        id: DecisionId,
        about: UserId,
        { state, rule }: Parameters<Moderation["Service"]["decidePhoto"]>[1],
      ) {
        const reversed = state !== "refused"
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE decisions SET reversed = ${reversed ? 1 : 0}, answered_at = ${now},
            answered_by = ${by}, read_at = NULL, rule = ${reversed ? sql`rule` : rule}
          WHERE id = ${id}`.pipe(Effect.orDie)
        if (reversed) yield* takenDown.forget(id)
        yield* writeDown(by, "decidedAppeal", about, reversed ? "reversed" : "rejected")
        yield* photos.decideAgain(id, state)
        yield* chatsOf.profileChanged(about)
      })

      /** Also of chats that ended because the account was closed. Those are copied a bit later,
       * and the profile only when the account is deleted. */
      const holdLocked = Effect.gen(function* () {
        const locked = sql`(SELECT about_id FROM reports WHERE locked_at IS NOT NULL)`
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE chat_copies SET held_at = ${now},
            held_by = ${"Tact"}, held_because = ${HELD_BY_LOCK}
          WHERE held_at IS NULL AND (person_a IN ${locked} OR person_b IN ${locked})`
        yield* sql`
          UPDATE profile_copies SET held_at = ${now},
            held_by = ${"Tact"}, held_because = ${HELD_BY_LOCK}
          WHERE held_at IS NULL AND user_id IN ${locked}`
      }).pipe(Effect.orDie)

      const lockMaterial = Effect.fn("Moderation.lockMaterial")(function* (
        by: string,
        id: DecisionId,
        about: UserId,
      ) {
        if (yield* isLocked(about)) return
        const isCase = yield* exists(sql`
          SELECT 1 FROM reports WHERE about_id = ${about}
          UNION ALL SELECT 1 FROM photos WHERE user_id = ${about} AND state IN ('checking', 'asked')
          UNION ALL SELECT 1 FROM chat_files WHERE user_id = ${about}`)
        if (!isCase) return yield* new NothingToDecide()
        const sent = yield* chatFiles(sql`user_id = ${about}`)
        const keep = reports.keepProfile(
          about,
          sent.map(({ message }) => message),
        )
        // Closing the account ends the chats, and deletes what is in them.
        if (sent.length > 0) yield* keep
        yield* store(by, "closed", { id, about, rule: "under18", note: "" })
        yield* closeAccount(about, id)
        yield* sql`DELETE FROM chat_files WHERE user_id = ${about}`.pipe(Effect.orDie)
        // Otherwise the profile is hidden first. Copying the pictures can take a moment.
        if (sent.length === 0) yield* keep
        yield* sql`UPDATE photos SET state = 'refused' WHERE user_id = ${about}`.pipe(Effect.orDie)
        yield* writeDown(by, "lockedMaterial", about, "closed")
        const now = yield* Clock.currentTimeMillis
        yield* sql`
          UPDATE reports SET locked_at = ${now}, closed_at = COALESCE(closed_at, ${now}),
            decision_id = COALESCE(decision_id, ${id})
          -- Not what is left of a try that failed. The clean-up deletes it.
          WHERE about_id = ${about} AND closed_at IS NOT 0`.pipe(Effect.orDie)
        yield* sql`
          INSERT INTO locked_people (about_id, decision_id, locked_at, locked_by)
          VALUES (${about}, ${id}, ${now}, ${by}) ON CONFLICT (about_id) DO NOTHING`.pipe(
          Effect.orDie,
        )
        yield* holdLocked
      })

      const queue = Effect.gen(function* () {
        const cases = yield* sql`
          SELECT about_id AS about, COUNT(*) AS reports, MIN(reported_at) AS since,
            json_group_array(DISTINCT reason) AS reasons
          FROM reports WHERE closed_at IS NULL
            AND id NOT IN (SELECT report.value
              FROM waiting_decisions, json_each(answer, '$.reports') AS report)
          GROUP BY about_id
          ORDER BY MAX(reason = 'under18') DESC, since LIMIT ${QUEUE_SIZE}`.pipe(
          Effect.flatMap(decodeCases),
        )
        const appeals = yield* sql`
          SELECT id AS decision, about_id AS about, measure, appealed_at AS since,
            decided_by AS decidedBy
          FROM decisions WHERE appealed_at IS NOT NULL AND reversed IS NULL
            -- Those wait among the photos.
            AND measure NOT IN ('photo', 'chatPhoto')
            AND id NOT IN (SELECT answer ->> 'decision' FROM waiting_decisions
              WHERE answer ->> 'decision' IS NOT NULL)
          ORDER BY appealed_at LIMIT ${QUEUE_SIZE}`.pipe(Effect.flatMap(decodeAppeals))
        const now = yield* Clock.currentTimeMillis
        const waiting = yield* sql`
          SELECT photos.id, kind = 'video' AS isVideo, state, added_at AS since,
            (SELECT json_object('refusedBy', decided_by, 'note', COALESCE(appeal_note, ''))
              FROM decisions WHERE decisions.id = decision_id) AS appeal, NULL AS chat
          FROM photos JOIN profiles USING (user_id)
          WHERE state IN ('checking', 'asked') AND closed_by IS NULL
          UNION ALL
          SELECT chat_files.id, message ->> 'clip' IS NOT NULL, 'checking', added_at, NULL,
            json_object('endsAt', ends_at)
          FROM chat_files JOIN chats ON chats.id = chat_id
          WHERE ends_at IS NULL OR ends_at > ${now}
          ORDER BY since LIMIT ${QUEUE_SIZE}`.pipe(Effect.flatMap(decodePhotos))
        return { missed: yield* missedDates.waiting, cases, appeals, photos: waiting }
      }).pipe(Effect.orDie, Effect.withSpan("Moderation.queue"))

      const deleteCopies = Effect.gen(function* () {
        const before = (yield* Clock.currentTimeMillis) - Duration.toMillis(COPIES_STAY)
        const old = yield* sql`
          SELECT reports.id, files, messages FROM reports
          LEFT JOIN decisions ON decisions.id = decision_id
          WHERE closed_at <= ${before} AND locked_at IS NULL AND copies_deleted_at IS NULL
            AND (appealed_at IS NULL OR answered_at <= ${before}) LIMIT ${REPORTS_AT_ONCE}`.pipe(
          Effect.flatMap(decodeCopies),
          Effect.orDie,
        )
        yield* runAll(
          old.map((row) =>
            Effect.gen(function* () {
              const messages = yield* decodeMessages(row.messages)
              const ids = [
                ...(yield* decodeFiles(row.files)).map((file) => file.id),
                ...messages
                  .filter(({ photo, clip }) => photo ?? clip)
                  .map(({ id }) => PhotoId.make(id)),
              ]
              if (ids.length > 0) yield* files.remove(row.id, ids)
              yield* sql`
                UPDATE reports SET profile = '{}', messages = '[]', dates = '[]', files = '[]',
                  page = NULL, note = '', copies_deleted_at = ${yield* Clock.currentTimeMillis}
                WHERE id = ${row.id}`
            }),
          ),
          { concurrency: 5 },
        )
        return moreIf(old.length === REPORTS_AT_ONCE)
      })

      /** Accounts that nobody can get back: too late for an appeal, or it was rejected. */
      const deleteClosedAccounts = Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis
        const over = yield* sql`
          SELECT user_id AS id FROM profiles JOIN decisions ON decisions.id = closed_by
          WHERE (appealed_at IS NULL AND decided_at <= ${now - Duration.toMillis(APPEAL_WITHIN)})
            OR (reversed = 0 AND answered_at <= ${now - Duration.toMillis(REJECTED_ACCOUNT_STAYS)})
          LIMIT ${ACCOUNTS_AT_ONCE}`.pipe(Effect.flatMap(decodeIds), Effect.orDie)
        yield* runAll(
          over.map(({ id }) =>
            Effect.gen(function* () {
              yield* accounts.deleteAccount(id)
              yield* photos.deleteFiles(id)
              yield* chatsOf.leave(id)
            }),
          ),
        )
        return moreIf(over.length === ACCOUNTS_AT_ONCE)
      })

      return Moderation.of({
        queue,
        openCase,
        decideCase,
        findPeople,
        writeDownAppeal,
        decideAppeal,
        openPhoto: Effect.fn("Moderation.openPhoto")(function* (by, id) {
          const [sent] = yield* chatFiles(sql`id = ${id}`)
          if (sent !== undefined) {
            const { photo, clip } = sent.message
            const about = sent.user_id
            yield* writeDown(by, "openedPhoto", about)
            const path = (clip ?? photo)?.path ?? ""
            const file = {
              id,
              isVideo: clip !== null,
              state: "checking",
              captions: [],
              path,
            } as const
            return { about, file, isInChat: true }
          }
          const { about, length: _, ...file } = yield* photoToDecide(id)
          yield* writeDown(by, "openedPhoto", about)
          const path = yield* photos.pathFor(file, "moderator")
          return { about, file: { ...file, path }, isInChat: false }
        }),
        decidePhoto: Effect.fn("Moderation.decidePhoto")(function* (by, decision) {
          const [sent] = yield* chatFiles(sql`id = ${decision.id}`)
          if (sent !== undefined) return yield* decideChatFile(by, sent, decision)
          const { about, state: now, isVideo } = yield* photoToDecide(decision.id)
          const state: PhotoState = decision.state
          const [appeal] = yield* sql`
            SELECT decision_id AS id FROM photos JOIN decisions ON decisions.id = decision_id
            WHERE photos.id = ${decision.id} AND state = 'asked'`.pipe(
            Effect.flatMap(decodeAppealed),
            Effect.orDie,
          )
          if (appeal !== undefined) return yield* answerPhotoAppeal(by, appeal.id, about, decision)
          // Somebody only agrees with the AI, so nothing changes for the owner.
          if (state === now) return yield* writeDown(by, "decidedPhoto", about, state)
          if (state === "refused") {
            const { rule, note } = decision
            yield* store(by, "photo", { id: decision.decision, about, rule, note }, decision.id)
            const jpeg = isVideo ? null : yield* files.get(about, decision.id)
            if (jpeg !== null) yield* takenDown.remember(decision.decision, jpeg)
          }
          yield* writeDown(by, "decidedPhoto", about, state)
          yield* photos.decide(
            decision.id,
            state,
            state === "refused" ? decision.decision : undefined,
          )
          yield* chatsOf.profileChanged(about)
        }),
        forgetPhoto: Effect.fn("Moderation.forgetPhoto")(function* (by, decision) {
          const [photo] = yield* sql`
            SELECT about_id AS id FROM decisions
            WHERE id = ${decision} AND id IN (SELECT decision_id FROM fingerprints)`.pipe(
            Effect.flatMap(decodeIds),
            Effect.orDie,
          )
          if (photo === undefined) return yield* new NothingToDecide()
          yield* writeDown(by, "forgotPhoto", photo.id)
          yield* takenDown.forget(decision)
        }),
        lockMaterial,
        log: Effect.fn("Moderation.log")(function* (before, { words = "", opened = true } = {}) {
          const about = words === "" ? [] : yield* people.named(words)
          return yield* sql`
            SELECT number, at, moderator, did, about_id AS about, outcome FROM moderation_log
            WHERE ${before === null ? sql`1` : sql`number < ${before}`}
              AND ${opened ? sql`1` : sql`did NOT IN ('openedCase', 'openedPhoto')`}
              AND (instr(lower(outcome), lower(${words})) > 0
                OR about_id IN (SELECT value FROM json_each(${JSON.stringify(about)})))
            ORDER BY number DESC LIMIT ${LOG_PAGE}`.pipe(Effect.flatMap(decodeLog), Effect.orDie)
        }),
        cleanUp: Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis
          const old = now - Duration.toMillis(DECISIONS_STAY)
          return yield* runAll([
            holdLocked,
            deleteCopies,
            deleteClosedAccounts,
            missedDates.cleanUp,
            lateCancels.cleanUp,
            sql`
              DELETE FROM decisions WHERE COALESCE(answered_at, decided_at) <= ${old}
                AND id NOT IN (SELECT closed_by FROM profiles WHERE closed_by IS NOT NULL)`,
            sql`
              DELETE FROM reports WHERE closed_at <= ${old} AND copies_deleted_at IS NOT NULL`,
            sql`DELETE FROM moderation_log WHERE at <= ${old}`,
            sql`DELETE FROM fingerprints
              WHERE taken_down_at <= ${now - Duration.toMillis(FINGERPRINTS_STAY)}`,
            sql`DELETE FROM ai_opinions WHERE asked_at <= ${now - Duration.toMillis(OPINIONS_STAY)}`,
          ])
        }).pipe(Effect.withSpan("Moderation.cleanUp")),
      })
    }),
  )
}
