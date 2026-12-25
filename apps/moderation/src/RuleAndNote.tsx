import { MAX_DECISION_NOTE, ReportReason } from "@tact/api"
import { useId } from "react"
import { Select, Textarea } from "./ui/parts.tsx"
import { reasons } from "./words.ts"

/** What the person will read about a decision. */
export function RuleAndNote({
  rule,
  note,
  onRule,
  onNote,
}: {
  rule: ReportReason
  note: string
  onRule: (rule: ReportReason) => void
  onNote: (note: string) => void
}) {
  const id = useId()
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}rule`} className="text-sm">
          What it was about
        </label>
        <Select
          id={`${id}rule`}
          value={rule}
          onChange={({ target }) => {
            const picked = ReportReason.literals.find((each) => each === target.value)
            if (picked) onRule(picked)
          }}
        >
          {ReportReason.literals.map((each) => (
            <option key={each} value={each}>
              {reasons[each]}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}note`} className="text-sm">
          What happened, in a sentence or two
        </label>
        <Textarea
          id={`${id}note`}
          value={note}
          maxLength={MAX_DECISION_NOTE}
          onChange={({ target }) => onNote(target.value)}
        />
        <p className="text-xs text-muted-foreground">
          The person reads this as it is, so write in the language of their profile. Never say or
          hint who reported them, or which page of the profile was open.
        </p>
      </div>
    </>
  )
}
