import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton } from "../ui/icons.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"

/** Who someone is talking to, at the top of a chat. */
export function ChatHeader({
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
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: 8,
        paddingHorizontal: 24,
        gap: 12,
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
          {name === undefined ? (
            <View style={{ height: 24, justifyContent: "center" }}>
              <TextBar width={96} />
            </View>
          ) : (
            <Text look="strong" accessibilityRole="header" numberOfLines={1}>
              {name}
            </Text>
          )}
          <Text look="small" color={colors.quiet}>
            {line}
          </Text>
        </View>
      </Pressable>
      {end}
    </View>
  )
}
