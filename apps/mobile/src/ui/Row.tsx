import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { Forward } from "./icons.tsx"
import { TextBar } from "./Loading.tsx"
import { useShapes } from "./shapes.ts"
import { type Color, useSurface } from "./surface.tsx"
import { Text } from "./Text.tsx"

/** One line of a list in the settings. With `onPress` all of it can be pressed. */
export function Row({
  drawing,
  title,
  titleColor = "text",
  value,
  valueColor = "soft",
  loading = false,
  end,
  onPress,
}: {
  /** Stands in front, on the page where someone edits their profile. */
  drawing?: ReactNode
  title: string
  titleColor?: Color
  value?: string
  valueColor?: Color
  /** The value is on its way. Something of the same size stands there until then. */
  loading?: boolean
  /** What stands on the right, instead of the arrow. */
  end?: ReactNode
  onPress?: () => void
}) {
  const { line } = useSurface()
  const shapes = useShapes(loading)
  const style = {
    minHeight: drawing === undefined ? 64 : 86,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: drawing === undefined ? 12 : 16,
    borderBottomWidth: 1,
    borderColor: line,
  } as const
  const content = (
    <>
      {drawing}
      <View style={{ flex: 1, gap: 2 }}>
        <Text look="item" color={titleColor}>
          {title}
        </Text>
        {shapes && (
          <View style={{ height: 20, justifyContent: "center" }}>
            <TextBar width={120} height={11} />
          </View>
        )}
        {!shapes && value !== undefined && (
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
