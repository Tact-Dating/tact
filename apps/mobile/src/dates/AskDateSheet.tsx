import { type ChatDate, DateId, DateIdea } from "@tact/api"
import * as Crypto from "expo-crypto"
import { type ReactNode, useEffect, useState } from "react"
import { Pressable, ScrollView, View, type ViewStyle } from "react-native"
import type { DateCommand } from "../chat/liveChat.ts"
import type { Thread } from "../chat/thread.ts"
import { PlaceRow } from "../places/PlaceRow.tsx"
import type { PickedPlace } from "../places/pickedPlace.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Sticker, type StickerName } from "../ui/Sticker.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import {
  askTitle,
  DAY_PARTS,
  type DayPart,
  nextDays,
  partOf,
  startOf,
  TIMES,
  timeText,
} from "./days.ts"
import { ideaStickers, partStickers } from "./stickers.ts"

type Ask = Extract<DateCommand, { _tag: "AskForDate" }>

/** What someone picked and wrote before they closed the sheet without asking. */
export interface Draft {
  /** The question that it would change. */
  readonly of: DateId | null
  readonly startsAt: number
  readonly idea: DateIdea | null
  readonly place: PickedPlace | null
}

/** The place of a date that was asked for already. */
const placeIn = ({ place, spot }: ChatDate): PickedPlace | null =>
  place === "" ? null : { name: place, spot }

/** Until they pick something else. Today it can be too late for that. */
const FIRST = { part: "evening", time: "19:00" } as const

const firstTime = (day: Date, now: number): { part: DayPart; time: string } => {
  const isAhead = (time: string) => startOf(day, time) > now
  if (isAhead(FIRST.time)) return FIRST
  const time = [...TIMES.evening, ...TIMES.night].find(isAhead)
  return time === undefined ? FIRST : timeOf(startOf(day, time))
}

const timeOf = (at: number) => ({ part: partOf(at), time: timeText(at) })

/** A day, a part of it, a time, and what to do. Everything but the place is a tap. */
export function AskDateSheet({
  thread,
  before,
  draft,
  day: agreed,
  onAsk,
  onClose,
}: {
  thread: Thread
  /** An own question that they change. */
  before: ChatDate | null
  /** From the last time this was open. */
  draft: Draft | null
  /** The day that the two seem to have agreed on. */
  day: Date | null
  onAsk: (ask: Ask) => void
  /** With what they left unasked, for the next time. */
  onClose: (draft: Draft | null) => void
}) {
  const texts = useTexts()
  const shown = useShownName()
  const now = useNow()
  // Tomorrow, if they have no other day yet. Midnight can pass while this is open, but the days stay the ones they are looking at.
  const [days] = useState(() => nextDays(now))
  const of = before?.id ?? null
  const [from] = useState(() =>
    draft?.of === of && draft.startsAt > now
      ? draft
      : before && { ...before, place: placeIn(before) },
  )
  // A day they just agreed on is newer than the one in the draft.
  const wanted = (before === null ? agreed : null) ?? (from && new Date(from.startsAt))
  const firstDay = days.findIndex((day) => day.toDateString() === wanted?.toDateString())
  const [day, setDay] = useState(firstDay < 0 ? (days[1] as Date) : (days[firstDay] as Date))
  const [start] = useState(() => {
    const kept = from && timeOf(from.startsAt)
    return kept && startOf(day, kept.time) > now ? kept : firstTime(day, now)
  })
  const [part, setPart] = useState(start.part)
  const [time, setTime] = useState<string>(start.time)
  const [idea, setIdea] = useState(from?.idea ?? null)
  const [place, setPlace] = useState(from?.place ?? null)
  /** The server knows it by its id, so it can go out again after a lost connection. */
  const [sent, setSent] = useState<DateId | null>(null)

  const startsAt = startOf(day, time)
  const isGone = (each: string) => startOf(day, each) <= now

  const { refused, said, status } = thread
  // Without a connection it goes out later, and the chat says so.
  const isLate = said.some(
    ({ command, late }) => late && command._tag === "AskForDate" && command.id === sent,
  )
  const asked = sent !== null && (status?.date?.id === sent || isLate)
  const reason = sent !== null && refused?.id === sent ? refused.reason : null
  // The other person was faster. Their question is in the chat now.
  const done = asked || reason === "taken"
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when it is done
  useEffect(() => {
    if (done) onClose(null)
  }, [done])
  const waiting = sent !== null && reason === null

  /** Another day or part can leave a time that is over, or is no time of that part. */
  const pick = (nextDay: Date, nextPart: typeof part) => {
    const isAhead = (each: string) => startOf(nextDay, each) > now
    const parts = [nextPart, ...DAY_PARTS]
    const fits = parts.find((each) => TIMES[each].some(isAhead)) ?? nextPart
    const times: ReadonlyArray<string> = TIMES[fits]
    setDay(nextDay)
    setPart(fits)
    if (!times.includes(time) || !isAhead(time)) setTime(times.find(isAhead) ?? time)
  }

  const leave = () => onClose(waiting ? null : { of, startsAt, idea, place })

  return (
    <BottomSheet close={texts.dates.notNow} onClose={leave}>
      <Text look="step" accessibilityRole="header" style={{ marginBottom: 14 }}>
        {askTitle(startsAt, idea && texts.dates.forIdeas[idea], texts)}
      </Text>
      <ScrollView
        horizontal
        accessibilityRole="radiogroup"
        accessibilityLabel={texts.dates.whichDay}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -24, flexGrow: 0 }}
        contentContainerStyle={{ gap: 6, paddingHorizontal: 24 }}
      >
        {days.map((each) => (
          <Tile
            key={each.getTime()}
            picked={each === day}
            disabled={
              !Object.values(TIMES).some((times) => times.some((time) => startOf(each, time) > now))
            }
            label={texts.dates.day(texts.dates.weekdays[each.getDay()] ?? "", each.getDate())}
            onPress={() => pick(each, part)}
            style={{ width: 62, height: 66, flexGrow: 0, flexBasis: "auto", borderRadius: 16 }}
          >
            <Text
              look="label"
              color={each === day ? "onMain" : "text"}
              style={{ fontSize: 13, lineHeight: 17 }}
            >
              {texts.dates.shortWeekdays[each.getDay()]}
            </Text>
            <Text look="heading" color={each === day ? "onMain" : "text"} style={{ marginTop: -4 }}>
              {String(each.getDate())}
            </Text>
          </Tile>
        ))}
      </ScrollView>
      <Four label={texts.dates.whichPart}>
        {DAY_PARTS.map((each) => (
          <Tile
            key={each}
            picked={each === part}
            disabled={TIMES[each].every(isGone)}
            label={texts.dates.parts[each]}
            onPress={() => pick(day, each)}
            sticker={partStickers[each]}
          />
        ))}
      </Four>
      <Times
        times={TIMES[part]}
        picked={time}
        isGone={isGone}
        label={texts.dates.whichTime}
        onPick={setTime}
      />
      <Ideas picked={idea} onPick={setIdea} />
      <Text look="label" style={{ fontSize: 15, marginTop: 4 }}>
        {texts.dates.place}
      </Text>
      <PlaceRow place={place} onChange={setPlace} />
      <Problem text={reason === null || reason === "taken" ? null : texts.dates.problems[reason]} />
      <MainButton
        label={texts.dates.ask(shown(thread.peer?.name ?? ""))}
        disabled={startsAt <= now}
        waiting={waiting && texts.loading.sending}
        onPress={() => {
          const id = DateId.make(Crypto.randomUUID())
          setSent(id)
          onAsk({
            _tag: "AskForDate",
            id,
            startsAt,
            idea,
            place: place?.name.trim() ?? "",
            spot: place?.spot ?? null,
          })
        }}
        style={{ marginTop: 8 }}
      />
    </BottomSheet>
  )
}

/** In rows of four. The night has fewer, and keeps their size. */
const Times = ({
  times,
  picked,
  isGone,
  label,
  onPick,
}: {
  times: ReadonlyArray<string>
  picked: string
  isGone: (time: string) => boolean
  label: string
  onPick: (time: string) => void
}) => (
  <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ gap: 6 }}>
    {[0, 4].map((from) => (
      <View key={from} style={{ flexDirection: "row", gap: 6 }}>
        {[0, 1, 2, 3].map((at) => {
          const time = times[from + at]
          return time === undefined ? (
            <View key={at} style={{ flexGrow: 1, flexBasis: 0 }} />
          ) : (
            <Tile
              key={time}
              picked={time === picked}
              disabled={isGone(time)}
              label={time}
              onPress={() => onPick(time)}
              style={{ height: 44 }}
            />
          )
        })}
      </View>
    ))}
  </View>
)

/** What to do on a date. It can be left out. */
function Ideas({
  picked,
  onPick,
}: {
  picked: DateIdea | null
  onPick: (idea: DateIdea | null) => void
}) {
  const texts = useTexts()
  return (
    <Four label={texts.dates.whichIdea}>
      {DateIdea.literals.map((each) => (
        <Tile
          key={each}
          picked={each === picked}
          label={texts.dates.ideas[each]}
          // A second tap takes it off again.
          onPress={() => onPick(each === picked ? null : each)}
          sticker={ideaStickers[each]}
        />
      ))}
    </Four>
  )
}

const Four = ({ label, children }: { label: string; children: ReactNode }) => (
  <View
    accessibilityRole="radiogroup"
    accessibilityLabel={label}
    style={{ flexDirection: "row", gap: 6 }}
  >
    {children}
  </View>
)

/** With a picture they are white until they are picked, and otherwise light green. */
function Tile({
  picked,
  disabled = false,
  sticker,
  label,
  onPress,
  style,
  children,
}: {
  picked: boolean
  disabled?: boolean
  /** Stands over the label. */
  sticker?: StickerName
  label: string
  onPress: () => void
  style?: ViewStyle
  /** Instead of the label. */
  children?: ReactNode
}) {
  const surface = useSurface()
  const plain = sticker === undefined ? surface.tile : undefined
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: picked, disabled }}
      aria-checked={picked}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          flexGrow: 1,
          flexBasis: 0,
          minWidth: 0,
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          paddingVertical: sticker === undefined ? 0 : 8,
          paddingHorizontal: 2,
          borderRadius: 14,
          backgroundColor: picked ? surface.main : plain,
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      {sticker !== undefined && <Sticker fill name={sticker} height={54} />}
      {children ?? (
        <Text
          look="label"
          color={picked ? "onMain" : "text"}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ fontSize: 14, lineHeight: 18, maxWidth: "100%" }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  )
}
