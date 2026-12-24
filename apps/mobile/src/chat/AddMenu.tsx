import { Pressable, View } from "react-native"
import { cameraDrawing, glassesDrawing } from "../dates/drawings.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { Drawing, type Lines } from "../ui/Drawing.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Behind the "+": everything that is not a message in words. */
export function AddMenu({
  hasDate,
  onPhoto,
  onDate,
  onClose,
}: {
  /** They agreed on one, so there is nothing to ask. */
  hasDate: boolean
  onPhoto: () => void
  onDate: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  return (
    <BottomSheet close={texts.addMenu.cancel} onClose={onClose}>
      <Text look="title" accessibilityRole="header" style={{ marginBottom: 14 }}>
        {texts.addMenu.title}
      </Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Tile lines={cameraDrawing} label={texts.chatPhoto.take} onPress={onPhoto} />
        <Tile
          lines={glassesDrawing}
          label={hasDate ? texts.addMenu.yourDate : texts.addMenu.date}
          onPress={onDate}
        />
      </View>
      <LinkButton label={texts.addMenu.cancel} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

const Tile = ({ lines, label, onPress }: { lines: Lines; label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => ({
      flex: 1,
      minHeight: 144,
      padding: 14,
      gap: 14,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.bubble,
      opacity: pressed ? 0.7 : 1,
    })}
  >
    <Drawing lines={lines} size={48} />
    <Text look="label" style={{ textAlign: "center" }}>
      {label}
    </Text>
  </Pressable>
)
