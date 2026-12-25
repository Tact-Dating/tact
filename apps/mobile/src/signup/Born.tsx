import { ADULT_AGE, ageOn, isRealDate } from "@tact/api"
import { useEffect, useRef, useState } from "react"
import { useWindowDimensions, View } from "react-native"
import type { Texts } from "../texts/languages.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Sheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { localDay } from "./today.ts"
import { ROW, WHEEL_HEIGHT, Wheel } from "./Wheel.tsx"

/** Under the wheels, with room for two lines. */
const NOTE = { minHeight: 48, textAlign: "center" } as const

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
  const small = useWindowDimensions().width < 360
  const [start] = useState(() => rowsOf(known))
  const [rows, setRows] = useState(start)
  const [confirming, setConfirming] = useState(false)
  const { waiting, problem, ask } = useAsk()

  const chosen = rows.day > 0 && rows.month > 0 && rows.year > 0
  const typed = dateOf(rows)
  const date = chosen && isRealDate(typed) && typed <= localDay() ? typed : null

  const { isReady, gapOf } = useMissing({
    date: date !== null ? null : chosen ? texts.born.noSuchDate : texts.missing.born,
  })

  const sent = useRef(false)
  useEffect(() => {
    if (!saveAtOnce || known === null || sent.current) return
    sent.current = true
    void ask(() => onDone(known))
  })

  return (
    <Screen onBack={onBack}>
      <Text look="title" accessibilityRole="header">
        {texts.born.title}
      </Text>
      <Missing
        gap={gapOf("date")}
        style={{ gap: 24 }}
        textStyle={NOTE}
        otherwise={
          <Text color="soft" accessibilityLiveRegion="polite" style={NOTE}>
            {noteFor(rows, date, texts)}
          </Text>
        }
      >
        <View style={{ flexDirection: "row" }}>
          <Middle />
          <View style={{ width: small ? 56 : 76 }}>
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
          <View style={{ width: small ? 64 : 92 }}>
            <Wheel
              name={texts.born.year}
              rows={YEARS}
              start={start.year}
              onChange={(year) => setRows((rows) => ({ ...rows, year }))}
            />
          </View>
        </View>
      </Missing>
      <View style={{ gap: 12 }}>
        <Problem text={problem} />
        <MainButton
          label={texts.common.continue}
          waiting={waiting && texts.loading.saving}
          onPress={() => isReady() && setConfirming(true)}
        />
      </View>
      {confirming && date !== null && (
        <Sheet
          asks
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

/** Behind the row in the middle, which is the one that is picked. */
const Middle = () => (
  <Paper
    surface="butter"
    seed={5}
    style={{
      position: "absolute",
      top: (WHEEL_HEIGHT - ROW) / 2 - 4,
      left: -6,
      right: -6,
      height: ROW + 8,
      pointerEvents: "none",
    }}
  />
)
