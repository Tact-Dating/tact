import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { Drawing } from "../ui/Drawing.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import { glassesDrawing } from "./drawings.ts"

/** Above the field in a chat: something about a date that can wait until they have finished writing. */
export function DateNotice({
  title,
  action,
  onAction,
  onLater,
}: {
  title: string
  action: string
  onAction: () => void
  onLater: () => void
}) {
  const texts = useTexts()
  const button = { flexGrow: 1, minHeight: 48, paddingHorizontal: 14 } as const
  return (
    <View style={{ padding: 20, borderRadius: 24, backgroundColor: colors.notice }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 14 }}>
        <Drawing lines={glassesDrawing} size={42} />
        <Text
          accessibilityRole="header"
          style={{ flex: 1, fontFamily: fonts.title, fontSize: 24, lineHeight: 28 }}
        >
          {title}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <SecondButton label={texts.dates.notYet} onPress={onLater} style={button} />
        <MainButton label={action} onPress={onAction} style={button} />
      </View>
    </View>
  )
}
