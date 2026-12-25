import { View } from "react-native"
import { Text } from "../ui/Text.tsx"

/** What the screens about a closed account say. */
export const Words = ({ title, lines }: { title: string; lines: ReadonlyArray<string> }) => (
  <View style={{ gap: 14 }}>
    <Text look="title" accessibilityRole="header">
      {title}
    </Text>
    {lines.map((line, at) => (
      <Text key={line} look={at === 0 ? "lead" : "body"} color="soft">
        {line}
      </Text>
    ))}
  </View>
)
