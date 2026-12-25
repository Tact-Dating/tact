import { StatusBar } from "expo-status-bar"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "../ui/icons.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { useShapes } from "../ui/shapes.ts"
import { On, useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"

/** Who someone is talking to, at the top of a chat. */
export function ChatHeader(props: Parameters<typeof Header>[0]) {
  return (
    <On surface="pine">
      <StatusBar style="light" />
      <Header {...props} />
    </On>
  )
}

function Header({
  picture,
  name,
  line,
  end,
  onBack,
  onPerson,
}: {
  picture: ReactNode
  /** Undefined until we know it. */
  name: string | undefined
  line: string
  end?: ReactNode
  onBack: () => void
  /** Opens the profile. */
  onPerson?: (() => void) | undefined
}) {
  const texts = useTexts()
  const { ground } = useSurface()
  const waits = useShapes(name === undefined)
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingTop: insets.top + 6,
        paddingBottom: 14,
        paddingLeft: 24,
        paddingRight: 16,
        gap: 4,
        backgroundColor: ground,
      }}
    >
      <BackButton label={texts.chat.back} onPress={onBack} />
      <Pressable
        disabled={onPerson === undefined}
        accessible={onPerson !== undefined}
        accessibilityRole={onPerson && "button"}
        accessibilityLabel={onPerson && name && `${texts.person.open(name)}. ${line}`}
        onPress={onPerson}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        {picture}
        <View style={{ flex: 1 }}>
          {name === undefined || waits ? (
            <View style={{ height: 26, justifyContent: "center" }}>
              <TextBar width={96} />
            </View>
          ) : (
            <Text look="heading" accessibilityRole="header" numberOfLines={1}>
              {name}
            </Text>
          )}
          <Text look="small" color="soft">
            {line}
          </Text>
        </View>
      </Pressable>
      {end}
    </View>
  )
}
