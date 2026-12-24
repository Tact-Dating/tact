import { ADULT_AGE, ageOn, isRealDate } from "@tact/api"
import { useEffect, useRef, useState } from "react"
import { View } from "react-native"
import Svg, { Path } from "react-native-svg"
import type { Texts } from "../texts/languages.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Sheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, night } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { localDay } from "./today.ts"
import { Wheel } from "./Wheel.tsx"

const DAYS = Array.from({ length: 31 }, (_, index) => String(index + 1))
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 100 }, (_, index) => String(THIS_YEAR - index))

/** Rows of the three wheels. 0 means nothing is chosen yet. */
interface Rows {
  readonly day: number
  readonly month: number
  readonly year: number
}

const rowsOf = (date: string | null): Rows => {
  if (date === null) return { day: 0, month: 0, year: 0 }
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number)
  return { day, month, year: THIS_YEAR - year + 1 }
}

const yearOf = ({ year }: Rows) => THIS_YEAR - year + 1

const dateOf = (rows: Rows) =>
  [yearOf(rows), String(rows.month).padStart(2, "0"), String(rows.day).padStart(2, "0")].join("-")

const noteFor = (rows: Rows, date: string | null, { born }: Texts) => {
  const chosen = rows.day > 0 && rows.month > 0 && rows.year > 0
  if (chosen && date === null) return born.noSuchDate
  const age = date === null ? 0 : ageOn(localDay(), date)
  return age >= ADULT_AGE ? born.yourAge(age) : born.rule
}

export function Born({
  known,
  saveAtOnce = false,
  onBack,
  onDone,
}: {
  known: string | null
  /** The date was chosen before signing in, so it only has to be sent. */
  saveAtOnce?: boolean
  onBack: () => void
  onDone: (date: string) => Promise<string | null>
}) {
  const texts = useTexts()
  const { sure } = texts.born
  const [start] = useState(() => rowsOf(known))
  const [rows, setRows] = useState(start)
  const [confirming, setConfirming] = useState(false)
  const { waiting, problem, ask } = useAsk()

  const chosen = rows.day > 0 && rows.month > 0 && rows.year > 0
  const typed = dateOf(rows)
  const date = chosen && isRealDate(typed) && typed <= localDay() ? typed : null

  const sent = useRef(false)
  useEffect(() => {
    if (!saveAtOnce || known === null || sent.current) return
    sent.current = true
    void ask(() => onDone(known))
  })

  return (
    <Screen on="dark" onBack={onBack}>
      <Text look="big" color={night.text} accessibilityRole="header">
        {texts.born.title}
      </Text>
      <View style={{ gap: 24 }}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Lines />
          <View style={{ width: 60 }}>
            <Wheel
              name={texts.born.day}
              rows={DAYS}
              start={start.day}
              onChange={(day) => setRows((rows) => ({ ...rows, day }))}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Wheel
              name={texts.born.month}
              rows={texts.born.months}
              start={start.month}
              onChange={(month) => setRows((rows) => ({ ...rows, month }))}
            />
          </View>
          <View style={{ width: 84 }}>
            <Wheel
              name={texts.born.year}
              rows={YEARS}
              start={start.year}
              onChange={(year) => setRows((rows) => ({ ...rows, year }))}
            />
          </View>
        </View>
        <Text color={night.quiet} accessibilityLiveRegion="polite" style={{ minHeight: 48 }}>
          {noteFor(rows, date, texts)}
        </Text>
      </View>
      <View style={{ gap: 12 }}>
        <Problem dark text={problem} />
        <MainButton
          label={texts.common.continue}
          on="dark"
          disabled={date === null || waiting}
          onPress={() => setConfirming(true)}
        />
      </View>
      {confirming && date !== null && (
        <Sheet
          title={sure.question(ageOn(localDay(), date))}
          text={sure.text(
            texts.time.date(rows.day, texts.born.months[rows.month - 1] ?? "", yearOf(rows)),
          )}
          action={sure.yes}
          keep={sure.no}
          waiting={waiting}
          problem={null}
          onClose={() => setConfirming(false)}
          onAction={() => {
            setConfirming(false)
            void ask(() => onDone(date))
          }}
        />
      )}
    </Screen>
  )
}

/** Two lines, as if drawn by hand, around the row in the middle. */
function Lines() {
  const line = {
    fill: "none",
    stroke: colors.sun,
    strokeWidth: 2.5,
    strokeLinecap: "round",
  } as const
  return (
    <Svg
      viewBox="0 0 334 60"
      preserveAspectRatio="none"
      width="100%"
      height={60}
      style={{ position: "absolute", top: 110, left: 0, pointerEvents: "none" }}
    >
      <Path d="M2 3 L70 1.5 L150 4 L236 1.5 L332 3" {...line} />
      <Path d="M2 57 L92 58.5 L180 56 L262 58.5 L332 56.5" {...line} />
    </Svg>
  )
}
