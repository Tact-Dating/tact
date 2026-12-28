import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { Forward } from "./icons.tsx"
import { Paper } from "./Paper.tsx"
import type { Color } from "./surface.tsx"
import { Text } from "./Text.tsx"

/** A piece of paper under the photos that opens something. */
export const PaperRow = ({
  drawing,
  title,
  text,
  textColor = "text",
  seed = 9,
  tilt = -0.4,
  disabled = false,
  arrow = true,
  onPress,
}: {
  drawing: ReactNode
  title: string
  text: string
  textColor?: Color
  seed?: number
  tilt?: number
  disabled?: boolean
  arrow?: boolean
  onPress: () => void
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled }}
    disabled={disabled}
    onPress={onPress}
    style={({ pressed }) => ({ marginTop: 18, opacity: pressed || disabled ? 0.6 : 1 })}
  >
    <Paper
      surface="paper"
      seed={seed}
      tilt={tilt}
      style={{
        minHeight: 76,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: 12,
        paddingHorizontal: 18,
      }}
    >
      {drawing}
      <View style={{ flex: 1 }}>
        <Text look="heading">{title}</Text>
        <Text color={textColor} style={{ fontSize: 15, lineHeight: 20, marginTop: 2 }}>
          {text}
        </Text>
      </View>
      {arrow && <Forward />}
    </Paper>
  </Pressable>
)
