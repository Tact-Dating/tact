import { type Language, MAX_DECISION_NOTE } from "@tact/api"
import { useId, useState } from "react"
import { nameOfLanguage, type Screen, textsIn } from "./reads.ts"
import { Chip, Heading, Text, Textarea } from "./ui/parts.tsx"

/** The exact words that stand on the phone afterwards, with a translation for the moderator. */
export function Reads({
  language,
  screenIn,
  note,
}: {
  language: Language
  screenIn: (language: Language) => Screen
  note: {
    readonly text: string
    /** What it says in English. Null once the moderator has changed it. */
    readonly english: string | null
    /** Undefined when it can't be changed any more. */
    readonly onChange?: (text: string) => void
  } | null
}) {
  const [inEnglish, setInEnglish] = useState(false)
  const field = useId()
  const shown = inEnglish ? "en" : language
  const { title, lines, rule, canAsk } = screenIn(shown)
  const { decision } = textsIn(shown)
  return (
    <div className="flex flex-col gap-3">
      {language !== "en" && (
        <div className="flex flex-wrap gap-2">
          <Chip on={!inEnglish} onClick={() => setInEnglish(false)}>
            {nameOfLanguage(language)}
          </Chip>
          <Chip on={inEnglish} onClick={() => setInEnglish(true)}>
            In English, for you
          </Chip>
        </div>
      )}
      <div lang={shown} className="flex flex-col gap-3 rounded-md bg-paper p-[18px]">
        <Heading className="text-[25px]">{title}</Heading>
        {lines.map((line) => (
          <Text key={line} className="text-ink">
            {line}
          </Text>
        ))}
        {rule !== undefined && <Fact label={decision.about} text={decision.rules[rule]} />}
        {note !== null &&
          (note.onChange !== undefined && !inEnglish ? (
            <div className="flex flex-col gap-1">
              <label htmlFor={field} className="text-[13px] text-soft">
                {decision.note}
              </label>
              <Textarea
                id={field}
                value={note.text}
                maxLength={MAX_DECISION_NOTE}
                onChange={({ target }) => note.onChange?.(target.value)}
              />
            </div>
          ) : (
            note.text !== "" && (
              <Fact
                label={decision.note}
                text={
                  inEnglish
                    ? (note.english ?? `Not translated, because you wrote it: “${note.text}”`)
                    : note.text
                }
              />
            )
          ))}
        {rule !== undefined && <Text className="text-sm">{decision.byPerson}</Text>}
        {canAsk && (
          <span className="text-sm font-semibold underline underline-offset-[3px]">
            {decision.askAgain}
          </span>
        )}
      </div>
    </div>
  )
}

const Fact = ({ label, text }: { label: string; text: string }) => (
  <div>
    <p className="text-[13px] text-soft">{label}</p>
    <p className="mt-0.5 text-[15px] leading-snug break-words whitespace-pre-wrap">{text}</p>
  </div>
)
