import type { Decision } from "@tact/api"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Which rule a decision was about, what the moderator wrote, and that a person decided. */
export function DecisionFacts({ decision: { rule, note } }: { decision: Decision }) {
  const texts = useTexts()
  return (
    <View style={{ gap: 14, padding: 18, borderRadius: 18, backgroundColor: colors.field }}>
      <Fact label={texts.decision.about} text={texts.decision.rules[rule]} />
      {note !== "" && <Fact label={texts.decision.note} text={note} />}
      <Text look="small" color={colors.quiet}>
        {texts.decision.byPerson}
      </Text>
    </View>
  )
}

const Fact = ({ label, text }: { label: string; text: string }) => (
  <View style={{ gap: 2 }}>
    <Text look="small" color={colors.quiet}>
      {label}
    </Text>
    <Text>{text}</Text>
  </View>
)
