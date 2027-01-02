import {
  type ChatCommand,
  ChatDate,
  type ChatNews,
  canSayHere,
  canSayMissed,
  DATE_DAYS,
  DATES_A_DAY,
  DateId,
  DateOutcome,
  type DateRefusal,
  dateQuestion,
  isAhead,
  isLateToCancel,
  OPEN_AFTER_DATE,
  openTimes,
  Spot,
  UserId,
  WAITS_FOR,
} from "@tact/api"
import { CopiedDate } from "@tact/api/moderation"
import { Duration, Effect, Schema } from "effect"
import type { SqlClient } from "effect/sql"
import { DateNews, remindAt } from "../notifications/dateNews.ts"
import type { SaidMissed } from "../safety/MissedDates.ts"

/** When both are asked about a date. */
export interface DateTimes {
  readonly stillOnFrom: (date: { readonly startsAt: number; readonly agreedAt: number }) => number
  readonly howFrom: (date: { readonly startsAt: number; readonly agreedAt: number }) => number
  /** When the phones of those who haven't said that they will be there show a reminder. */
  readonly remindAt: (date: { readonly startsAt: number; readonly agreedAt: number }) => number
  /** From when on somebody who has come can say that the other one didn't. */
  readonly waitedAt: (date: { readonly startsAt: number; readonly hereAt: number }) => number
}

/** Long enough before to change plans, and soon enough to know. */
export const DATE_TIMES: DateTimes = {
  stillOnFrom: ({ startsAt, agreedAt }) => {
    const sixHours = startsAt - Duration.toMillis("6 hours")
    const reminder = remindAt(startsAt)
    // The reminder of the evening before already asks.
    return reminder > agreedAt ? Math.min(sixHours, reminder) : sixHours
  },
  remindAt: ({ startsAt }) => remindAt(startsAt),
  howFrom: ({ startsAt }) => startsAt + Duration.toMillis("3 hours"),
  // Whoever comes early waits for nobody yet.
  waitedAt: ({ startsAt, hereAt }) => Math.max(startsAt, hereAt) + Duration.toMillis(WAITS_FOR),
}

const DateRow = Schema.Struct({
  id: DateId,
  asked_by: UserId,
  state: Schema.Literals([...ChatDate.fields.state.literals, "takenBack"]),
  ended_by: Schema.NullOr(UserId),
  starts_at: Schema.Int,
  idea: ChatDate.fields.idea,
  place: Schema.String,
  after_seq: Schema.Int,
  still_on_from: Schema.NullOr(Schema.Int),
  how_from: Schema.NullOr(Schema.Int),
  both_liked: Schema.BooleanFromBit,
  changed_at: Schema.Int,
  version: Schema.Int,
})
const PersonRow = Schema.Struct({
  person: UserId,
  coming: Schema.BooleanFromBit,
  outcome: Schema.NullOr(DateOutcome),
  seen: Schema.Int,
})
const decodeSpots = Schema.decodeUnknownEffect(Schema.Array(Spot))
const decodeHere = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ person: UserId, at: Schema.Int })),
)

const decodeMissed = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      date: DateId,
      about: UserId,
      saidBy: UserId,
      startsAt: Schema.Int,
      place: Schema.String,
      hereAt: Schema.Int,
      saidAt: Schema.Int,
      leftAt: Schema.NullOr(Schema.Int),
      cameAfterAll: Schema.BooleanFromBit,
    }),
  ),
)
const decodeLateCancels = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({
      date: DateId,
      by: UserId,
      other: UserId,
      startsAt: Schema.Int,
      cancelledAt: Schema.Int,
      warned: Schema.BooleanFromBit,
    }),
  ),
)
const decodeDates = Schema.decodeUnknownEffect(Schema.Array(DateRow))
const decodeAsked = Schema.decodeUnknownEffect(
  Schema.Array(
    Schema.Struct({ ...CopiedDate.fields, times: Schema.fromJsonString(Schema.Array(Schema.Int)) }),
  ),
)
const decodeTimes = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ at: Schema.Int })))
const decodePeople = Schema.decodeUnknownEffect(Schema.Array(PersonRow))
const decodeReminders = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ date: DateId, at: Schema.Int })),
)
const decodeForPhones = Schema.decodeUnknownEffect(
  Schema.Array(Schema.Struct({ person: UserId, kind: DateNews.fields.kind, startsAt: Schema.Int })),
)
const decodeCounts = Schema.decodeUnknownEffect(Schema.Array(Schema.Struct({ count: Schema.Int })))

type Command<Tag extends ChatCommand["_tag"]> = Extract<ChatCommand, { _tag: Tag }>

/** More than the two can need, and few enough to read. */
const DATES_IN_COPY = 50

/** The last date of a chat, and what only one of the two may know about it. */
export interface StoredDate {
  readonly date: ChatDate
  readonly changedAt: number
  readonly outcomeOf: (userId: UserId) => DateOutcome | null
  /** The other person did something about it that this one has not seen. */
  readonly isNewFor: (userId: UserId) => boolean
}

/**
 * The date as the one who came sees it once the other one has left the chat. Null unless it had
 * begun: before that, a goodbye is as good as cancelling.
 */
export const leftWaiting = (date: ChatDate | null, me: UserId, leftAt: number) =>
  date?.waiting?.by === me && leftAt >= date.startsAt ? left(date, leftAt) : null

const left = (date: ChatDate, leftAt: number): ChatDate => ({
  ...date,
  waiting: date.waiting && {
    ...date.waiting,
    until: Math.min(date.waiting.until, Math.max(leftAt, date.startsAt)),
  },
})

/**
 * The dates of one chat, in the tables of its Durable Object. Whoever calls this
 * has checked that the person is in the chat, and that it is open.
 */
export const makeDates = (sql: SqlClient.SqlClient, times: DateTimes) => {
  const createTables = Effect.gen(function* () {
    yield* sql`CREATE TABLE IF NOT EXISTS dates (
      nth INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
      asked_by TEXT NOT NULL, asked_at INTEGER NOT NULL, state TEXT NOT NULL, ended_by TEXT,
      starts_at INTEGER NOT NULL, idea TEXT, place TEXT NOT NULL, after_seq INTEGER NOT NULL,
      still_on_from INTEGER, how_from INTEGER, both_liked INTEGER NOT NULL DEFAULT 0,
      changed_at INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 1)`
    // "seen" is the last version of the date that was on this person's screen.
    yield* sql`CREATE TABLE IF NOT EXISTS date_people (
      date TEXT NOT NULL, person TEXT NOT NULL, coming INTEGER NOT NULL DEFAULT 0,
      outcome TEXT, seen INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (date, person))`
    // Who has picked badges. Which ones is not kept in the chat.
    yield* sql`CREATE TABLE IF NOT EXISTS date_badges (
      date TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY (date, person))`
    // Apart from the dates, because these two go as soon as nobody needs them.
    yield* sql`CREATE TABLE IF NOT EXISTS date_spots (
      date TEXT PRIMARY KEY, latitude REAL NOT NULL, longitude REAL NOT NULL)`
    yield* sql`CREATE TABLE IF NOT EXISTS date_arrivals (
      date TEXT NOT NULL, person TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (date, person))`
    // Every time that was offered. Dates from before there could be several have none here.
    yield* sql`CREATE TABLE IF NOT EXISTS date_times (
      date TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (date, at))`
    // Those that were asked instead of what the other person had asked.
    yield* sql`CREATE TABLE IF NOT EXISTS date_instead (date TEXT PRIMARY KEY)`
    // The same without a time, from the first version.
    yield* sql`DROP TABLE IF EXISTS date_here`
    // Stays after a goodbye, until the database has it.
    yield* sql`CREATE TABLE IF NOT EXISTS date_missed (
      date TEXT PRIMARY KEY, about TEXT NOT NULL, said_by TEXT NOT NULL,
      starts_at INTEGER NOT NULL, place TEXT NOT NULL, here_at INTEGER NOT NULL,
      said_at INTEGER NOT NULL, left_at INTEGER, came_after_all INTEGER NOT NULL DEFAULT 0)`
    // Cancelled shortly before. Stays after a goodbye, until the database has it.
    yield* sql`CREATE TABLE IF NOT EXISTS date_late_cancels (
      date TEXT PRIMARY KEY, person TEXT NOT NULL, other TEXT NOT NULL, starts_at INTEGER NOT NULL,
      cancelled_at INTEGER NOT NULL, warned INTEGER NOT NULL)`
    // Gone as soon as its time has come.
    yield* sql`CREATE TABLE IF NOT EXISTS date_reminders (
      date TEXT PRIMARY KEY, at INTEGER NOT NULL)`
    // What their phones still have to hear. Stays after a goodbye, until they were told.
    yield* sql`CREATE TABLE IF NOT EXISTS date_for_phones (
      person TEXT PRIMARY KEY, kind TEXT NOT NULL, starts_at INTEGER NOT NULL)`
  })

  const last = Effect.gen(function* () {
    const [row] = yield* sql`SELECT * FROM dates ORDER BY nth DESC LIMIT 1`.pipe(
      Effect.flatMap(decodeDates),
    )
    return row
  })

  const current = Effect.gen(function* () {
    const row = yield* last
    if (row === undefined || row.state === "takenBack") return null
    const people = yield* sql`
      SELECT person, coming, outcome, seen FROM date_people
      WHERE date = ${row.id} ORDER BY person`.pipe(Effect.flatMap(decodePeople))
    const [spot] = yield* sql`
      SELECT latitude, longitude FROM date_spots WHERE date = ${row.id}`.pipe(
      Effect.flatMap(decodeSpots),
    )
    const offered = yield* sql`SELECT at FROM date_times WHERE date = ${row.id} ORDER BY at`.pipe(
      Effect.flatMap(decodeTimes),
    )
    const instead = yield* sql`SELECT 1 FROM date_instead WHERE date = ${row.id}`
    const here =
      yield* sql`SELECT person, at FROM date_arrivals WHERE date = ${row.id} ORDER BY person`.pipe(
        Effect.flatMap(decodeHere),
      )
    const [first] = here
    const isSaid = yield* sql`SELECT 1 FROM date_missed WHERE date = ${row.id}`
    const waits = row.state === "agreed" && here.length === 1 && isSaid.length === 0
    const rowOf = (userId: UserId) => people.find(({ person }) => person === userId)
    return {
      date: {
        id: row.id,
        askedBy: row.asked_by,
        state: row.state,
        endedBy: row.ended_by,
        startsAt: row.starts_at,
        times: offered.map(({ at }) => at),
        instead: instead.length > 0,
        idea: row.idea,
        place: row.place,
        spot: spot ?? null,
        after: row.after_seq,
        stillOnFrom: row.still_on_from,
        howFrom: row.how_from,
        coming: people.filter(({ coming }) => coming).map(({ person }) => person),
        hereBy: here.map(({ person }) => person),
        waiting:
          waits && first
            ? {
                by: first.person,
                until: times.waitedAt({ startsAt: row.starts_at, hereAt: first.at }),
              }
            : null,
        bothLiked: row.both_liked,
      },
      changedAt: row.changed_at,
      outcomeOf: (userId) => rowOf(userId)?.outcome ?? null,
      isNewFor: (userId) => row.version > (rowOf(userId)?.seen ?? 0),
    } satisfies StoredDate
  })

  /** The newest dates for a report, the oldest of them first. Not how they went, which stays secret. */
  const asked = sql`
    SELECT asked_by AS askedBy, asked_at AS askedAt, state, ended_by AS endedBy,
      starts_at AS startsAt, idea, place,
      (SELECT json_group_array(at) FROM (SELECT at FROM date_times WHERE date = asked.id ORDER BY at))
        AS times
    FROM (SELECT * FROM dates ORDER BY nth DESC LIMIT ${DATES_IN_COPY}) AS asked ORDER BY nth`.pipe(
    Effect.flatMap(decodeAsked),
  )

  /** Everything up to now was on the screen of this person. */
  const markSeen = Effect.fnUntraced(function* (userId: UserId) {
    yield* sql`INSERT INTO date_people (date, person, seen)
      SELECT id, ${userId}, version FROM dates WHERE nth = (SELECT MAX(nth) FROM dates)
      ON CONFLICT (date, person) DO UPDATE SET seen = excluded.seen`
  })

  const lastSeq = sql.literal("(SELECT COALESCE(MAX(seq), 0) FROM messages)")

  const ask = Effect.fnUntraced(function* (
    userId: UserId,
    { id, startsAt, times: offered, idea, place, spot, insteadOf }: Command<"AskForDate">,
    now: number,
  ) {
    const refuse = (reason: DateRefusal) => Effect.succeed(reason)
    // The phone asks again when it did not hear back.
    const known = yield* sql`SELECT 1 FROM dates WHERE id = ${id}`
    if (known.length > 0) return null
    // One can be over by now, when it was offered without a connection.
    const times = openTimes({ startsAt, times: [...new Set(offered)].sort((a, b) => a - b) }, now)
    const last = times.at(-1)
    if (last === undefined || last > now + Duration.toMillis(Duration.days(DATE_DAYS))) {
      return yield* refuse("time")
    }
    const before = (yield* current)?.date ?? null
    const theirs = before?.state === "asked" && before.askedBy !== userId && before.startsAt > now
    const isOn = before?.state === "agreed" && now < (before.howFrom ?? before.startsAt)
    // Their question may have changed since. Then this is no answer to it.
    if ((theirs && before.id !== insteadOf) || isOn) return yield* refuse("taken")
    const [asked] = yield* sql`
      SELECT COUNT(*) AS count FROM dates
      WHERE asked_by = ${userId} AND asked_at > ${now - Duration.toMillis("1 day")}`.pipe(
      Effect.flatMap(decodeCounts),
    )
    if ((asked?.count ?? 0) >= DATES_A_DAY) return yield* refuse("tooMany")
    yield* sql`
      INSERT INTO dates (id, asked_by, asked_at, state, starts_at, idea, place, after_seq, changed_at)
      VALUES (${id}, ${userId}, ${now}, 'asked', ${last}, ${idea}, ${place}, ${lastSeq}, ${now})`
    for (const at of times) {
      yield* sql`INSERT INTO date_times (date, at) VALUES (${id}, ${at})`
    }
    const changesOwn = before?.state === "asked" && before.askedBy === userId && before.instead
    if (theirs || changesOwn) yield* sql`INSERT INTO date_instead (date) VALUES (${id})`
    if (spot !== null) {
      yield* sql`INSERT INTO date_spots (date, latitude, longitude)
        VALUES (${id}, ${spot.latitude}, ${spot.longitude})`
    }
    yield* markSeen(userId)
    return null
  })

  const change = Effect.fnUntraced(function* (
    userId: UserId,
    id: DateId,
    columns: Record<string, string | number | null>,
    now: number,
  ) {
    yield* sql`
      UPDATE dates SET ${sql.update({ ...columns, changed_at: now })},
        after_seq = ${lastSeq}, version = version + 1
      WHERE id = ${id}`
    yield* markSeen(userId)
  })

  /** The end that a chat gets because of a date, or undefined when nothing changed. */
  type NewEnd = number | undefined

  const answer = Effect.fnUntraced(function* (
    userId: UserId,
    { id, yes, startsAt: picked }: Command<"AnswerDate">,
    now: number,
  ) {
    const date = (yield* current)?.date
    if (date?.id !== id || dateQuestion(date, userId, null, now) !== "answer") {
      return undefined as NewEnd
    }
    if (!yes) {
      yield* change(userId, id, { state: "declined", ended_by: userId }, now)
      return undefined
    }
    const startsAt = picked ?? date.startsAt
    if (!openTimes(date, now).includes(startsAt)) return undefined
    const stillOnFrom = times.stillOnFrom({ startsAt, agreedAt: now })
    const reminder = times.remindAt({ startsAt, agreedAt: now })
    if (stillOnFrom > now) {
      yield* sql`INSERT INTO date_reminders (date, at) VALUES (${id}, ${reminder})`
    }
    yield* change(
      userId,
      id,
      {
        state: "agreed",
        starts_at: startsAt,
        // They have only just said yes, so there is nothing to ask.
        still_on_from: stillOnFrom > now ? stillOnFrom : null,
        how_from: times.howFrom({ startsAt, agreedAt: now }),
      },
      now,
    )
    return startsAt + Duration.toMillis(OPEN_AFTER_DATE)
  })

  const tellPhone = (person: UserId, kind: DateNews["kind"], startsAt: number) =>
    sql`INSERT OR REPLACE INTO date_for_phones (person, kind, starts_at)
      VALUES (${person}, ${kind}, ${startsAt})`

  /** These people were about to meet someone who isn't coming. Nothing if no date is ahead. */
  const callOff = Effect.fnUntraced(function* (people: ReadonlyArray<UserId>, now: number) {
    const date = (yield* current)?.date ?? null
    if (!isAhead(date, now)) return
    for (const person of people) yield* tellPhone(person, "cancelled", date.startsAt)
  })

  /**
   * Before this person cancels, or leaves the chat instead. Notes it if that is shortly before an
   * agreed date, but never when they don't feel safe.
   */
  const noteLateCancel = Effect.fnUntraced(function* (
    by: UserId,
    other: UserId,
    { notSafe, warned }: Pick<Command<"CancelDate">, "notSafe" | "warned">,
    now: number,
  ) {
    const date = (yield* current)?.date ?? null
    if (notSafe || !isLateToCancel(date, now)) return
    yield* sql`
      INSERT INTO date_late_cancels (date, person, other, starts_at, cancelled_at, warned)
      VALUES (${date.id}, ${by}, ${other}, ${date.startsAt}, ${now}, ${warned ? 1 : 0})
      ON CONFLICT DO NOTHING`
  })

  /** Once the time for it has come. Whoever has said that they will be there needs none. */
  const remind = Effect.fnUntraced(function* (
    people: ReadonlyArray<UserId>,
    canAnswer: boolean,
    now: number,
  ) {
    const due = yield* sql`DELETE FROM date_reminders WHERE at <= ${now} RETURNING date, at`.pipe(
      Effect.flatMap(decodeReminders),
    )
    const date = (yield* current)?.date
    if (!canAnswer || date === undefined || !due.some((each) => each.date === date.id)) return
    for (const person of people) {
      if (dateQuestion(date, person, null, now) !== "stillOn") continue
      yield* tellPhone(person, "reminder", date.startsAt)
    }
  })

  /** Says whether a date is cancelled that both had agreed on. */
  const cancel = Effect.fnUntraced(function* (userId: UserId, id: DateId, now: number) {
    const date = (yield* current)?.date
    if (date?.id !== id) return false
    if (date.state === "asked" && date.askedBy === userId) {
      yield* change(userId, id, { state: "takenBack" }, now)
    }
    if (!isAhead(date, now)) return false
    yield* change(userId, id, { state: "cancelled", ended_by: userId }, now)
    return true
  })

  const confirm = Effect.fnUntraced(function* (userId: UserId, id: DateId, now: number) {
    const date = (yield* current)?.date
    if (date?.id !== id || dateQuestion(date, userId, null, now) !== "stillOn") return
    yield* markSeen(userId)
    yield* sql`UPDATE date_people SET coming = 1 WHERE date = ${id} AND person = ${userId}`
  })

  /** The phone says that they are at the place. Saying it twice changes nothing. */
  const arrive = Effect.fnUntraced(function* (userId: UserId, id: DateId, now: number) {
    const date = (yield* current)?.date
    if (date?.id !== id || !canSayHere(date, now) || date.hereBy.includes(userId)) return
    yield* sql`INSERT INTO date_arrivals (date, person, at) VALUES (${id}, ${userId}, ${now})`
    const late = yield* sql`
      UPDATE date_missed SET came_after_all = 1 WHERE date = ${id} AND about = ${userId}
      RETURNING date`
    // Then both are asked how it went, like after every date.
    if (late.length > 0) yield* sql`UPDATE date_people SET outcome = NULL WHERE date = ${id}`
    // It is news for the other one. The card stays where it is among the messages.
    yield* sql`UPDATE dates SET changed_at = ${now}, version = version + 1 WHERE id = ${id}`
    yield* markSeen(userId)
  })

  /**
   * They waited, and nobody came. When the other one left the chat instead, nobody has to wait
   * any longer. `other` is who they waited for.
   */
  const sayMissed = Effect.fnUntraced(function* (
    userId: UserId,
    other: UserId,
    id: DateId,
    { now, leftAt }: { readonly now: number; readonly leftAt: number | null },
  ) {
    const stored = yield* current
    if (stored === null || stored.date.id !== id || stored.outcomeOf(userId) !== null) return
    const { startsAt, place } = stored.date
    if (!canSayMissed(leftAt === null ? stored.date : left(stored.date, leftAt), userId, now))
      return
    yield* sql`
      INSERT INTO date_missed (date, about, said_by, starts_at, place, here_at, said_at, left_at)
      SELECT ${id}, ${other}, ${userId}, ${startsAt}, ${place}, at, ${now}, ${leftAt}
      FROM date_arrivals WHERE date = ${id} AND person = ${userId}`
    yield* markSeen(userId)
    yield* sql`UPDATE date_people SET outcome = 'theyDidNotCome'
      WHERE date = ${id} AND person = ${userId}`
  })

  /** What the chat has to tell the database: the last one who didn't come, or came after all. */
  const missed = Effect.map(
    sql`
      SELECT date, about, said_by AS saidBy, starts_at AS startsAt, place, here_at AS hereAt,
        said_at AS saidAt, left_at AS leftAt, came_after_all AS cameAfterAll
      FROM date_missed ORDER BY said_at DESC LIMIT 1`.pipe(Effect.flatMap(decodeMissed)),
    ([row]): (SaidMissed & { readonly cameAfterAll: boolean }) | undefined => row,
  )

  /** The database has it, and nobody can arrive any more. Says whether anything was forgotten. */
  const forgetMissed = (now: number) =>
    Effect.map(
      sql`
        DELETE FROM date_missed WHERE starts_at <= ${now - Duration.toMillis(OPEN_AFTER_DATE)}
        RETURNING date`,
      (rows) => rows.length > 0,
    )

  /** Forgets where dates were, once they are over or don't take place. */
  const tidy = (now: number) => {
    const needed = sql`SELECT id FROM dates WHERE state IN ('asked', 'agreed')
      AND nth = (SELECT MAX(nth) FROM dates)
      AND starts_at > ${now - Duration.toMillis(OPEN_AFTER_DATE)}`
    return Effect.andThen(
      sql`DELETE FROM date_spots WHERE date NOT IN (${needed})`,
      Effect.andThen(
        sql`DELETE FROM date_arrivals WHERE date NOT IN (${needed})`,
        sql`DELETE FROM date_reminders WHERE date NOT IN (${needed})`,
      ),
    )
  }

  /** Says whether both have liked it now. What someone said once stays. */
  const sayHowItWent = Effect.fnUntraced(function* (
    userId: UserId,
    { id, outcome }: Command<"SayHowItWent">,
    now: number,
  ) {
    const stored = yield* current
    if (stored?.date.id !== id) return false
    if (dateQuestion(stored.date, userId, stored.outcomeOf(userId), now) !== "howItWent") {
      return false
    }
    yield* markSeen(userId)
    yield* sql`
      UPDATE date_people SET outcome = ${outcome} WHERE date = ${id} AND person = ${userId}`
    const [liked] = yield* sql`
      SELECT COUNT(*) AS count FROM date_people WHERE date = ${id} AND outcome = 'liked'`.pipe(
      Effect.flatMap(decodeCounts),
    )
    if (liked?.count !== 2) return false
    yield* change(userId, id, { both_liked: 1 }, now)
    return true
  })

  /** Says whether someone may pick badges now. They can once, after a date that they liked. */
  const mayPick = Effect.fnUntraced(function* (userId: UserId, id: DateId) {
    const stored = yield* current
    if (stored?.date.id !== id || stored.outcomeOf(userId) !== "liked") return false
    const picked = yield* sql`SELECT 1 FROM date_badges WHERE date = ${id} AND person = ${userId}`
    return picked.length === 0
  })

  const hasPicked = (userId: UserId, id: DateId) =>
    sql`INSERT INTO date_badges (date, person) VALUES (${id}, ${userId}) ON CONFLICT DO NOTHING`

  /** What the list of chats says about it to one person. */
  const newsFor = (
    { date, outcomeOf }: StoredDate,
    userId: UserId,
    now: number,
  ): ChatNews["date"] => {
    const asks = dateQuestion(date, userId, outcomeOf(userId), now)
    return asks === null && !isAhead(date, now) ? null : { startsAt: date.startsAt, asks }
  }

  /** The next time at which a date has something else to say, by itself. */
  const nextMoment = ({ date }: StoredDate, now: number) => {
    const { state, startsAt, stillOnFrom, howFrom } = date
    if (state !== "asked" && state !== "agreed") return null
    const over = startsAt + Duration.toMillis(OPEN_AFTER_DATE)
    const moments = [startsAt, ...(state === "agreed" ? [stillOnFrom, howFrom, over] : [])]
    const ahead = moments.filter((at) => at !== null && at > now) as ReadonlyArray<number>
    return ahead.length === 0 ? null : Math.min(...ahead)
  }

  return {
    createTables,
    current,
    asked,
    /** Whether there ever was one in this chat, so that its end can have moved. */
    any: Effect.map(sql`SELECT 1 FROM dates LIMIT 1`, (rows) => rows.length > 0),
    markSeen,
    ask,
    answer,
    cancel,
    confirm,
    arrive,
    sayMissed,
    missed,
    forgetMissed,
    tidy,
    sayHowItWent,
    mayPick,
    hasPicked,
    newsFor,
    nextMoment,
    callOff,
    noteLateCancel,
    lateCancels: sql`
      SELECT date, person AS "by", other, starts_at AS startsAt, cancelled_at AS cancelledAt, warned
      FROM date_late_cancels`.pipe(Effect.flatMap(decodeLateCancels)),
    /** The database has it. */
    forgetLateCancel: (id: DateId) => sql`DELETE FROM date_late_cancels WHERE date = ${id}`,
    remind,
    nextReminder: Effect.map(
      sql`SELECT date, at FROM date_reminders ORDER BY at LIMIT 1`.pipe(
        Effect.flatMap(decodeReminders),
      ),
      ([next]) => next?.at ?? null,
    ),
    forPhones: sql`SELECT person, kind, starts_at AS startsAt FROM date_for_phones`.pipe(
      Effect.flatMap(decodeForPhones),
    ),
    phoneKnows: (person: UserId) => sql`DELETE FROM date_for_phones WHERE person = ${person}`,
    forget: Effect.all([
      sql`DELETE FROM dates`,
      sql`DELETE FROM date_people`,
      sql`DELETE FROM date_badges`,
      sql`DELETE FROM date_spots`,
      sql`DELETE FROM date_times`,
      sql`DELETE FROM date_instead`,
      sql`DELETE FROM date_arrivals`,
      sql`DELETE FROM date_reminders`,
    ]),
  }
}
