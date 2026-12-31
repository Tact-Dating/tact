import {
  type ChatDate,
  DATE_IDEAS,
  DateId,
  type DateIdea,
  MAX_DATE_TIMES,
  openTimes,
} from "@tact/api"
import * as Crypto from "expo-crypto"
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react"
import { Pressable, ScrollView, useWindowDimensions, View, type ViewStyle } from "react-native"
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
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import {
  askTitle,
  briefList,
  DAY_PARTS,
  type DayPart,
  nextDays,
  partOf,
  startOf,
  TIMES,
} from "./days.ts"
import { ideaStickers, partStickers } from "./stickers.ts"

/** Of a sheet. Rows that scroll go over it to the edge of the screen. */
const SIDE = 24

type Ask = Extract<DateCommand, { _tag: "AskForDate" }>

/** What someone picked and wrote before they closed the sheet without asking. */
export interface Draft {
  /** The question that it would change or answer. */
  readonly of: DateId | null
  readonly times: ReadonlyArray<number>
  readonly idea: DateIdea | null
  readonly place: PickedPlace | null
}

/** The place of a date that was asked for already. */
const placeIn = ({ place, spot }: ChatDate): PickedPlace | null =>
  place === "" ? null : { name: place, spot }

/** This part of the day, or the first one that still has a time. */
const partWith = (day: Date, wanted: DayPart, now: number) =>
  [wanted, ...DAY_PARTS].find((part) => TIMES[part].some((time) => startOf(day, time) > now)) ??
  wanted

/**
 * Days and times that suit them, and what to do. Everything but the place is a tap. No time is
 * picked beforehand, because every tap on one adds it.
 */
export function AskDateSheet({
  thread,
  before,
  theirs,
  draft,
  day: agreed,
  onAsk,
  onClose,
}: {
  thread: Thread
  /** An own question that they change. */
  before: ChatDate | null
  /** The question of the other person, if they suggest something else instead. */
  theirs: ChatDate | null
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
  // Stays the one that they are answering, whatever comes in meanwhile.
  const [answered] = useState(theirs)
  const about = before ?? answered
  const of = about?.id ?? null
  const [from] = useState(() =>
    draft?.of === of ? draft : about && { ...about, times: [], place: placeIn(about) },
  )
  // A day they just agreed on is newer than what is in the draft.
  const [picks, setPicks] = useState<ReadonlyArray<number>>(() =>
    of === null && agreed !== null
      ? []
      : draft?.of === of
        ? draft.times
        : before === null
          ? []
          : openTimes(before, now),
  )
  const [start] = useState(() => {
    const [first] = picks.filter((at) => at > now)
    const wanted = agreed ?? new Date(first ?? answered?.startsAt ?? Number.NaN)
    const day = days.find((day) => day.toDateString() === wanted.toDateString()) ?? days[1]
    return {
      day: day as Date,
      part: partWith(day as Date, first === undefined ? "evening" : partOf(first), now),
    }
  })
  const [day, setDay] = useState(start.day)
  const [part, setPart] = useState(start.part)
  const [idea, setIdea] = useState(from?.idea ?? null)
  const [place, setPlace] = useState(from?.place ?? null)
  /** The server knows it by its id, so it can go out again after a lost connection. */
  const [sent, setSent] = useState<DateId | null>(null)

  // One can pass while this is open.
  const times = picks.filter((at) => at > now).sort((a, b) => a - b)
  const last = times.at(-1)
  const isFull = times.length === MAX_DATE_TIMES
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

  const openDay = (next: Date) => {
    setDay(next)
    setPart(partWith(next, part, now))
  }
  const toggle = (time: string) => {
    const at = startOf(day, time)
    setPicks(times.includes(at) ? times.filter((each) => each !== at) : [...times, at])
  }

  const leave = () => onClose(waiting ? null : { of, times, idea, place })
  const name = shown(thread.peer?.name ?? "")
  const { dates } = texts
  const offered = answered === null ? "" : briefList(openTimes(answered, now), now, texts)
  const note =
    times.length > 1
      ? [isFull && dates.allPicked, dates.theyPick(name)].filter(Boolean).join(" ")
      : offered === ""
        ? null
        : dates.theyOffered(name, offered)

  return (
    <BottomSheet close={texts.dates.notNow} onClose={leave}>
      <View accessibilityLiveRegion="polite" style={{ gap: 6, marginBottom: 14 }}>
        <Text look="step" accessibilityRole="header">
          {times.length === 0 && answered !== null
            ? dates.anotherTitle
            : askTitle(times, now, idea && dates.forIdeas[idea], texts)}
        </Text>
        {/* Up here, because the sheet grows upwards and the times stay under the finger. */}
        {note !== null && (
          <Text color="soft" style={{ fontSize: 15, lineHeight: 21 }}>
            {note}
          </Text>
        )}
      </View>
      <ScrollView
        horizontal
        accessibilityRole="radiogroup"
        accessibilityLabel={texts.dates.whichDay}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -SIDE, flexGrow: 0 }}
        contentContainerStyle={{ gap: 6, paddingHorizontal: SIDE }}
      >
        {days.map((each) => (
          <Tile
            key={each.getTime()}
            picked={each === day}
            disabled={
              !Object.values(TIMES).some((times) => times.some((time) => startOf(each, time) > now))
            }
            label={texts.dates.day(texts.dates.weekdays[each.getDay()] ?? "", each.getDate())}
            onPress={() => openDay(each)}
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
            {times.some((at) => new Date(at).toDateString() === each.toDateString()) && <Dot />}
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
            onPress={() => setPart(each)}
            sticker={partStickers[each]}
          />
        ))}
      </Four>
      <Times
        times={TIMES[part]}
        isPicked={(time) => times.includes(startOf(day, time))}
        isFull={isFull}
        isGone={isGone}
        label={texts.dates.whichTime}
        onPick={toggle}
      />
      <Ideas picked={idea} onPick={setIdea} />
      <Text look="label" style={{ fontSize: 15, marginTop: 4 }}>
        {texts.dates.place}
      </Text>
      <PlaceRow place={place} onChange={setPlace} />
      <Problem text={reason === null || reason === "taken" ? null : texts.dates.problems[reason]} />
      <MainButton
        label={answered === null ? dates.ask(name) : dates.suggest(name)}
        disabled={last === undefined}
        waiting={waiting && texts.loading.sending}
        onPress={() => {
          if (last === undefined) return
          const id = DateId.make(Crypto.randomUUID())
          setSent(id)
          onAsk({
            _tag: "AskForDate",
            id,
            startsAt: last,
            times,
            idea,
            place: place?.name.trim() ?? "",
            spot: place?.spot ?? null,
            insteadOf: answered?.id ?? null,
          })
        }}
        style={{ marginTop: 8 }}
      />
    </BottomSheet>
  )
}

/** Marks a day on which a time is picked. */
const Dot = () => (
  <View
    style={{
      position: "absolute",
      top: 7,
      right: 7,
      width: 9,
      height: 9,
      borderRadius: 5,
      backgroundColor: colors.peach,
    }}
  />
)

/** In rows of four. The night has fewer, and keeps their size. */
const Times = ({
  times,
  isPicked,
  isFull,
  isGone,
  label,
  onPick,
}: {
  times: ReadonlyArray<string>
  isPicked: (time: string) => boolean
  /** As many are picked as can be, so only those can be tapped. */
  isFull: boolean
  isGone: (time: string) => boolean
  label: string
  onPick: (time: string) => void
}) => (
  <View accessibilityLabel={label} style={{ gap: 6 }}>
    {[0, 4].map((from) => (
      <View key={from} style={{ flexDirection: "row", gap: 6 }}>
        {[0, 1, 2, 3].map((at) => {
          const time = times[from + at]
          return time === undefined ? (
            <View key={at} style={{ flexGrow: 1, flexBasis: 0 }} />
          ) : (
            <Tile
              key={time}
              role="checkbox"
              picked={isPicked(time)}
              disabled={isGone(time) || (isFull && !isPicked(time))}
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

const IDEA_GAP = 6
/** So many fit next to each other. The part of one shows that there are more. */
const IDEAS_SHOWN = 4.35

/** What to do on a date. It can be left out. */
function Ideas({
  picked,
  onPick,
}: {
  picked: DateIdea | null
  onPick: (idea: DateIdea | null) => void
}) {
  const texts = useTexts()
  const { width } = useWindowDimensions()
  const row = useRef<ComponentRef<typeof ScrollView>>(null)
  // One that isn't offered anymore stays as long as the sheet is open.
  const [ideas] = useState(() =>
    picked === null || DATE_IDEAS.some((each) => each === picked)
      ? DATE_IDEAS
      : [picked, ...DATE_IDEAS],
  )
  const [first] = useState(() => (picked === null ? 0 : ideas.indexOf(picked)))
  const tile = Math.min(78, (width - SIDE) / IDEAS_SHOWN - IDEA_GAP)
  return (
    <ScrollView
      ref={row}
      horizontal
      accessibilityRole="radiogroup"
      accessibilityLabel={texts.dates.whichIdea}
      showsHorizontalScrollIndicator={false}
      // The picked one can stand further to the right.
      onLayout={() =>
        first > 3 &&
        row.current?.scrollTo({ x: (first - 1.5) * (tile + IDEA_GAP), animated: false })
      }
      style={{ marginHorizontal: -SIDE, flexGrow: 0 }}
      contentContainerStyle={{ gap: IDEA_GAP, paddingHorizontal: SIDE }}
    >
      {ideas.map((each) => (
        <Tile
          key={each}
          picked={each === picked}
          label={texts.dates.ideas[each]}
          // A second tap takes it off again.
          onPress={() => onPick(each === picked ? null : each)}
          sticker={ideaStickers[each]}
          style={{ width: tile, flexGrow: 0, flexBasis: "auto" }}
        />
      ))}
    </ScrollView>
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
  role = "radio",
  picked,
  disabled = false,
  sticker,
  label,
  onPress,
  style,
  children,
}: {
  /** A checkbox if others can be picked with it. */
  role?: "radio" | "checkbox"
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
      accessibilityRole={role}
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
