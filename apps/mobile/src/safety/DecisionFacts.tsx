import type { Decision } from "@tact/api"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"

/** Which rule a decision was about, what the moderator wrote, and that a person decided. */
export function DecisionFacts({ decision: { rule, note } }: { decision: Decision }) {
  const texts = useTexts()
  return (
    <Paper
      surface="paper"
      seed={18}
      style={{ gap: 12, paddingVertical: 18, paddingHorizontal: 20 }}
    >
      <Fact label={texts.decision.about} text={texts.decision.rules[rule]} />
      {note !== "" && <Fact label={texts.decision.note} text={note} />}
      <Text look="small" color="soft">
        {texts.decision.byPerson}
      </Text>
    </Paper>
  )
}

const Fact = ({ label, text }: { label: string; text: string }) => (
  <View style={{ gap: 2 }}>
    <Text look="small" color="soft">
      {label}
    </Text>
    <Text>{text}</Text>
  </View>
)
