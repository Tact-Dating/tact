import { useAtomSet } from "@effect/atom-react"
import { AppealReason, type DecisionId, MAX_APPEAL_NOTE, type Me } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { TactApi } from "../api.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, Choice, MainButton } from "../ui/Button.tsx"
import { NoteField } from "../ui/NoteField.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { useBack } from "../useBack.ts"

/** Asks for another look at a decision. */
export function AppealForm({
  id,
  reasons = AppealReason.literals,
  onSent,
  onClose,
}: {
  id: DecisionId
  /** Those that can fit. */
  reasons?: ReadonlyArray<AppealReason>
  onSent: (me: Me) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const appeal = useAtomSet(TactApi.mutation("Appeal"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  const [reason, setReason] = useState<AppealReason | null>(
    reasons.length === 1 ? (reasons[0] ?? null) : null,
  )
  const [note, setNote] = useState("")
  useBack(onClose)

  const send = (reason: AppealReason) =>
    ask(async () => {
      const exit = await appeal({ payload: { id, reason, note } })
      if (exit._tag === "Success") onSent(exit.value)
      return problemOf(exit, texts)
    })
  return (
    <Screen surface="night" onBack={onClose}>
      <View>
        <Text look="title" accessibilityRole="header" style={{ marginBottom: 20 }}>
          {texts.appeal.title}
        </Text>
        {reasons.length > 1 && (
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            {reasons.map((each) => (
              <Choice
                key={each}
                one
                wide
                label={texts.appeal.reasons[each]}
                picked={reason === each}
                onPress={() => setReason(each)}
              />
            ))}
          </View>
        )}
        <NoteField
          label={texts.appeal.note}
          value={note}
          onChange={setNote}
          maxLength={MAX_APPEAL_NOTE}
        />
      </View>
      <View style={{ gap: 8 }}>
        {needs ?? <Problem text={problem} />}
        <MainButton
          label={texts.appeal.send}
          disabled={reason === null || blocked}
          waiting={waiting && texts.loading.sending}
          onPress={() => reason !== null && void send(reason)}
        />
        <BottomLink label={texts.appeal.notNow} onPress={onClose} />
      </View>
    </Screen>
  )
}
