import { View } from "react-native"
import { FaceAsked, FaceMatches } from "../ui/icons.tsx"
import { colors } from "../ui/theme.ts"

/** Stands for a photo that matches, or for one in which the phone found nothing to compare. */
export const Mark = ({
  matches = true,
  size = 32,
  label,
}: {
  matches?: boolean
  size?: number
  /** Without it, the words next to it say the same. */
  label?: string
}) => {
  const Icon = matches ? FaceMatches : FaceAsked
  return (
    <View
      {...(label !== undefined && {
        accessible: true,
        accessibilityRole: "image",
        accessibilityLabel: label,
      })}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: matches ? colors.butter : colors.paper,
      }}
    >
      <Icon color={colors.ink} size={Math.round(size * 0.58)} />
    </View>
  )
}
