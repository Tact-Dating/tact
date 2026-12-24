import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton } from "../ui/Button.tsx"
import { PhotoCameraIcon } from "../ui/icons.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Sticker } from "../ui/Sticker.tsx"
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
      <Text look="step" accessibilityRole="header" style={{ marginBottom: 14 }}>
        {texts.addMenu.title}
      </Text>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Way picture={<PhotoCameraIcon />} label={texts.chatPhoto.take} onPress={onPhoto} />
        <Way
          picture={<Sticker name="glasses" height={56} />}
          label={hasDate ? texts.addMenu.yourDate : texts.addMenu.date}
          onPress={onDate}
        />
      </View>
      <LinkButton label={texts.addMenu.cancel} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

const Way = ({
  picture,
  label,
  onPress,
}: {
  picture: ReactNode
  label: string
  onPress: () => void
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    style={({ pressed }) => ({
      flex: 1,
      minHeight: 130,
      padding: 14,
      gap: 10,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.mint,
      opacity: pressed ? 0.7 : 1,
    })}
  >
    {picture}
    <Text look="label" style={{ fontSize: 15, textAlign: "center" }}>
      {label}
    </Text>
  </Pressable>
)
