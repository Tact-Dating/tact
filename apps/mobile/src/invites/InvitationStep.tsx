import { type InviteCode, inviteCodeIn, spacedCode } from "@tact/api"
import * as Clipboard from "expo-clipboard"
import { useState } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SmallButton } from "../ui/Button.tsx"
import { Field } from "../ui/Field.tsx"
import { Missing, useMissing } from "../ui/Missing.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { keptCode } from "./keptCode.ts"

const shownAs = (code: InviteCode | null) => (code === null ? "" : spacedCode(code))

/** For someone who got a link. The store forgets which one it was, so they bring the code. */
export function InvitationStep({
  onBack,
  onDone,
}: {
  onBack: () => void
  /** Null for someone who goes on without a code. */
  onDone: (code: InviteCode | null) => void
}) {
  const texts = useTexts()
  const [typed, setTyped] = useState(() => shownAs(keptCode()))
  const code = inviteCodeIn(typed)
  const { isReady, gapOf } = useMissing({ code: code === null ? texts.missing.invite : null })
  const goOn = () => {
    if (isReady()) onDone(code)
  }
  const paste = async () => {
    const text = await Clipboard.getStringAsync().catch(() => "")
    // They may have copied the whole message.
    setTyped(shownAs(inviteCodeIn(text)) || text.trim().slice(0, 7))
  }
  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 12 }}>
        <Text look="title" accessibilityRole="header">
          {texts.invite.codeTitle}
        </Text>
        <Text look="lead" color="soft" style={{ marginBottom: 18 }}>
          {texts.invite.codeText}
        </Text>
        <Missing gap={gapOf("code")}>
          <Field
            label={texts.invite.code}
            value={typed}
            // Whoever pastes with the keyboard may have copied the whole message too.
            onChangeText={(next) =>
              setTyped(next.length > 8 ? shownAs(inviteCodeIn(next)) : next.toUpperCase())
            }
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="done"
            onSubmitEditing={goOn}
            style={{ letterSpacing: 2 }}
            after={<SmallButton label={texts.invite.paste} onPress={() => void paste()} />}
          />
        </Missing>
      </View>
      <View style={{ gap: 8 }}>
        <MainButton label={texts.common.continue} onPress={goOn} />
        <BottomLink label={texts.invite.without} onPress={() => onDone(null)} />
      </View>
    </Screen>
  )
}
