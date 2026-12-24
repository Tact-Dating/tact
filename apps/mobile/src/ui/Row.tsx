import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { Forward } from "./icons.tsx"
import { Text } from "./Text.tsx"
import { colors } from "./theme.ts"

/** One line of a list in the settings. With `onPress` all of it can be pressed. */
export function Row({
  drawing,
  title,
  value,
  valueColor = colors.quiet,
  end,
  onPress,
}: {
  /** Stands in front, on the page where someone edits their profile. */
  drawing?: ReactNode
  title: string
  value?: string
  valueColor?: string
  /** What stands on the right, instead of the arrow. */
  end?: ReactNode
  onPress?: () => void
}) {
  const style = {
    minHeight: drawing === undefined ? 64 : 88,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: drawing === undefined ? 12 : 18,
    borderBottomWidth: 1,
    borderColor: colors.hairline,
  } as const
  const content = (
    <>
      {drawing}
      <View style={{ flex: 1, gap: 2 }}>
        <Text look="label">{title}</Text>
        {value !== undefined && (
          <Text
            look="small"
            color={valueColor}
            numberOfLines={drawing === undefined ? undefined : 1}
          >
            {value}
          </Text>
        )}
      </View>
      {end ?? (onPress && <Forward />)}
    </>
  )
  if (onPress === undefined) return <View style={style}>{content}</View>
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [style, { opacity: pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  )
}
