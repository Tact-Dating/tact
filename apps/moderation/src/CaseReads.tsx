import { useAtomSet } from "@effect/atom-react"
import { ReportReason } from "@tact/api"
import type { Case } from "@tact/api/moderation"
import { useId, useState } from "react"
import { addressOf, goOnTo } from "./address.ts"
import { LOG, Moderation, QUEUE } from "./api.ts"
import { type About, openReports, reasonsOf } from "./CasePage.tsx"
import { newDecisionId } from "./newDecisionId.ts"
import { worstOf } from "./questions.ts"
import { Reads } from "./Reads.tsx"
import { afterCase, type CaseMeasure, languageFor, textsIn } from "./reads.ts"
import { sentenceFor } from "./sentences.ts"
import { Button } from "./ui/button.tsx"
import { Foot, Page, Problem, Text, Title, Top } from "./ui/parts.tsx"
import { useDecision } from "./useDecision.ts"
import { reasons } from "./words.ts"

/** The language of the person, as far as the profile says it. */
export const languageOf = ({ now, reports }: Case) => {
  const profile = now?.profile ?? reports.find(({ copy }) => copy !== null)?.copy?.profile
  return languageFor(profile?.details.languages ?? [])
}

const actions: Record<CaseMeasure, string> = {
  warning: "Send the warning",
  faceCheck: "Ask for the face check",
  closed: "Close the account",
}

export function CaseReads({ its, name, measure }: About & { measure: CaseMeasure }) {
  const { about } = its
  const save = useAtomSet(Moderation.mutation("DecideCase"), { mode: "promiseExit" })
  const [id] = useState(() => newDecisionId(about))
  const { waiting, problem, decide } = useDecision()
  const ruleField = useId()
  const language = languageOf(its)
  const open = openReports(its)
  const [rule, setRule] = useState<ReportReason>(() => worstOf(reasonsOf(open)))
  /** Null as long as nobody has changed the ready sentence. */
  const [own, setOwn] = useState<string | null>(null)
  const note = own ?? sentenceFor(language, rule)
  const send = () =>
    void decide(
      () =>
        save({
          payload: {
            id,
            about,
            reports: open.map((report) => report.id),
            measure,
            rule,
            note: note.trim(),
          },
          reactivityKeys: [QUEUE, LOG],
        }),
      () => goOnTo({ at: "decided", id }),
    )
  return (
    <Page>
      <Top back={addressOf({ at: "case", id: about })} />
      <Title>This is what {name} reads</Title>
      <Reads
        language={language}
        screenIn={(each) => afterCase(measure, rule, textsIn(each))}
        note={{
          text: note,
          english: own === null ? sentenceFor("en", rule) : null,
          onChange: setOwn,
        }}
      />
      <Text className="text-sm">
        The sentence in the white field is yours. Change it if you like, but never say who reported.
      </Text>
      <label htmlFor={ruleField} className="flex flex-col gap-1.5 text-sm text-soft">
        The rule it was about
        <select
          id={ruleField}
          value={rule}
          className="h-13 rounded-md border-[1.5px] border-field bg-white px-3 text-base text-ink"
          onChange={({ target }) => {
            const picked = ReportReason.literals.find((each) => each === target.value)
            if (picked) setRule(picked)
          }}
        >
          {ReportReason.literals.map((each) => (
            <option key={each} value={each}>
              {reasons[each]}
            </option>
          ))}
        </select>
      </label>
      {its.now === null && (
        <Text>
          {name} has no account any more, so nobody reads this in the app. It still counts as a
          decision.
        </Text>
      )}
      <Foot>
        <Problem text={problem} />
        <Button
          variant={measure === "closed" ? "danger" : "main"}
          disabled={waiting}
          onClick={send}
        >
          {actions[measure]}
        </Button>
      </Foot>
    </Page>
  )
}
