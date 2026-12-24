import { type ChatDate, DateId, DateIdea, MAX_PLACE_LENGTH } from "@tact/api"
import * as Crypto from "expo-crypto"
import { type ReactNode, useEffect, useState } from "react"
import { Pressable, ScrollView, View } from "react-native"
import type { DateCommand } from "../chat/liveChat.ts"
import type { Thread } from "../chat/thread.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Drawing } from "../ui/Drawing.tsx"
import { Field } from "../ui/Field.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { askTitle, DAY_PARTS, nextDays, partOf, startOf, TIMES, timeText } from "./days.ts"
import { ideaDrawings, partDrawings } from "./drawings.ts"

type Ask = Extract<DateCommand, { _tag: "AskForDate" }>

/** Tomorrow evening, until they pick something else. */
const FIRST = { part: "evening", time: "19:00" } as const

/** A day, a part of it, one of four times, and what to do. Everything but the place is a tap. */
export function AskDateSheet({
  thread,
  before,
  onAsk,
  onClose,
}: {
  thread: Thread
  /** An own question that they change. */
  before: ChatDate | null
  onAsk: (ask: Ask) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  // Midnight can pass while this is open. The days stay the ones they are looking at.
  const [days] = useState(() => nextDays(now))
  const first = days.findIndex(
    (day) => before !== null && day.toDateString() === new Date(before.startsAt).toDateString(),
  )
  const [day, setDay] = useState(first < 0 ? (days[1] as Date) : (days[first] as Date))
  const [part, setPart] = useState(before === null ? FIRST.part : partOf(before.startsAt))
  const [time, setTime] = useState<string>(before === null ? FIRST.time : timeText(before.startsAt))
  const [idea, setIdea] = useState(before?.idea ?? null)
  const [place, setPlace] = useState(before?.place ?? "")
  const [sent, setSent] = useState<Ask | null>(null)

  const startsAt = startOf(day, time)
  const isGone = (each: string) => startOf(day, each) <= now

  const { phase, refused, status } = thread
  // Goes out again after a lost connection. The server knows it by its id.
  const send = sent !== null && phase === "open"
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each connection
  useEffect(() => {
    if (sent !== null && send) onAsk(sent)
  }, [send, sent])

  const asked = sent !== null && status?.date?.id === sent.id
  const reason = sent !== null && refused?.id === sent.id ? refused.reason : null
  // The other person was faster. Their question is in the chat now.
  const done = asked || reason === "taken"
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when it is done
  useEffect(() => {
    if (done) onClose()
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

  return (
    <BottomSheet close={texts.dates.notNow} onClose={onClose}>
      <Text look="title" accessibilityRole="header" style={{ marginBottom: 14 }}>
        {askTitle(startsAt, idea && texts.dates.forIdeas[idea], texts)}
      </Text>
      <ScrollView
        horizontal
        accessibilityRole="radiogroup"
        accessibilityLabel={texts.dates.whichDay}
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -24, flexGrow: 0 }}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 24 }}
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
            style={{ width: 62, height: 66 }}
          >
            <Text style={{ fontSize: 13, lineHeight: 18 }}>
              {texts.dates.shortWeekdays[each.getDay()]}
            </Text>
            <Text look="strong" style={{ fontSize: 20, lineHeight: 27 }}>
              {each.getDate()}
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
            style={{ height: 88 }}
          >
            <Drawing lines={partDrawings[each]} size={36} />
            <Caption>{texts.dates.parts[each]}</Caption>
          </Tile>
        ))}
      </Four>
      <Four label={texts.dates.whichTime}>
        {TIMES[part].map((each) => (
          <Tile
            key={each}
            picked={each === time}
            disabled={isGone(each)}
            label={each}
            onPress={() => setTime(each)}
            style={{ height: 44, borderRadius: 22 }}
          >
            <Text look="label" style={{ fontSize: 15 }}>
              {each}
            </Text>
          </Tile>
        ))}
      </Four>
      <Four label={texts.dates.whichIdea}>
        {DateIdea.literals.map((each) => (
          <Tile
            key={each}
            picked={each === idea}
            label={texts.dates.ideas[each]}
            // A second tap takes it off again, because it can be left out.
            onPress={() => setIdea(each === idea ? null : each)}
            style={{ height: 88 }}
          >
            <Drawing lines={ideaDrawings[each]} size={36} />
            <Caption>{texts.dates.ideas[each]}</Caption>
          </Tile>
        ))}
      </Four>
      <Field
        accessibilityLabel={texts.dates.place}
        placeholder={texts.dates.place}
        value={place}
        onChangeText={setPlace}
        maxLength={MAX_PLACE_LENGTH}
        returnKeyType="done"
        style={{ height: 52, fontSize: 16, marginTop: 6 }}
      />
      <Problem text={reason === null || reason === "taken" ? null : texts.dates.problems[reason]} />
      <MainButton
        label={texts.dates.ask(thread.peer?.name ?? "")}
        disabled={startsAt <= now}
        waiting={waiting && texts.loading.sending}
        onPress={() =>
          setSent({
            _tag: "AskForDate",
            id: DateId.make(Crypto.randomUUID()),
            startsAt,
            idea,
            place: place.trim(),
          })
        }
        style={{ marginTop: 8 }}
      />
      <LinkButton label={texts.dates.notNow} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

const Four = ({ label, children }: { label: string; children: ReactNode }) => (
  <View
    accessibilityRole="radiogroup"
    accessibilityLabel={label}
    style={{ flexDirection: "row", gap: 8 }}
  >
    {children}
  </View>
)

const Caption = ({ children }: { children: string }) => (
  <Text
    numberOfLines={1}
    adjustsFontSizeToFit
    style={{ fontSize: 13, lineHeight: 18, marginTop: 4, maxWidth: "100%" }}
  >
    {children}
  </Text>
)

function Tile({
  picked,
  disabled = false,
  label,
  onPress,
  style,
  children,
}: {
  picked: boolean
  disabled?: boolean
  label: string
  onPress: () => void
  style: { width?: number; height: number; borderRadius?: number }
  children: ReactNode
}) {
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
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 4,
          borderWidth: 1,
          borderRadius: 16,
          borderColor: picked ? colors.burgundyLine : colors.choiceLine,
          backgroundColor: picked ? colors.burgundy : colors.field,
          opacity: disabled ? 0.4 : 1,
        },
        style.width === undefined && { flex: 1, minWidth: 0 },
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}
