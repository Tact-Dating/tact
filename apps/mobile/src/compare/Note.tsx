import { View } from "react-native"
import { SmallButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"

interface Way {
  readonly label: string
  readonly onPress: () => void
}

/** Something to decide about the own photos. Both ways are fine, if there are two. */
export const Note = ({
  title,
  text,
  first,
  second,
}: {
  title: string
  text: string
  first?: Way
  second: Way
}) => (
  <Paper surface="butter" seed={12} tilt={-0.5} style={{ marginTop: 18, padding: 20 }}>
    <Text look="heading">{title}</Text>
    <Text style={{ fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 14 }}>{text}</Text>
    <View style={{ flexDirection: "row", gap: 10 }}>
      {first && <SmallButton main={false} {...first} style={{ flex: 1 }} />}
      <SmallButton {...second} style={{ flex: 1 }} />
    </View>
  </Paper>
)
