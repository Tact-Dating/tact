import { useAtomSet } from "@effect/atom-react"
import { messageLines, Notify } from "@tact/api"
import { Image } from "expo-image"
import { Redirect } from "expo-router"
import { Linking, Pressable, View } from "react-native"
import { useAhead } from "../ahead.ts"
import { NOTIFY_KEY, notifyAhead, notifyAtom, TactApi } from "../api.ts"
import { NOTIFIES } from "../notifications/phone.ts"
import { usePermission } from "../notifications/usePermission.ts"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useLoaded } from "../useLoaded.ts"

/** Someone they could know, for the example. */
const SOMEONE = "Emma"

export default function Notifications() {
  return NOTIFIES ? <Choose /> : <Redirect href="/settings" />
}

function Choose() {
  const { common, face, notifications: texts } = useTexts()
  const lines = messageLines[useLanguage()]
  const notify = useLoaded(notifyAtom)
  const { permission, ask } = usePermission()
  const save = useAtomSet(TactApi.mutation("SetNotify"), { mode: "promiseExit" })
  const change = useAhead(notifyAhead)
  const examples: Record<Notify, string | null> = {
    onlyNew: lines.onlyNew,
    withName: lines.withName(SOMEONE),
    nothing: null,
  }
  const wantsSome = notify.value !== undefined && notify.value !== "nothing"
  return (
    <SettingsScreen title={texts.title}>
      {!notify.failed && (
        <View accessibilityRole="radiogroup" style={{ gap: 12, marginTop: 10 }}>
          {Notify.literals.map((each) => {
            const picked = notify.value === each
            const example = examples[each]
            return (
              <Pressable
                key={each}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked }}
                aria-checked={picked}
                disabled={notify.value === undefined}
                onPress={() => {
                  if (picked) return
                  change(
                    () => each,
                    () => save({ payload: { notify: each }, reactivityKeys: [NOTIFY_KEY] }),
                  )
                }}
                style={{
                  gap: 5,
                  padding: 18,
                  borderRadius: 18,
                  backgroundColor: picked ? colors.pine : colors.mint,
                }}
              >
                <On surface={picked ? "pine" : "mint"}>
                  <Text look="heading">{texts.options[each].title}</Text>
                  <Text style={{ fontSize: 15, lineHeight: 21 }}>{texts.options[each].text}</Text>
                </On>
                {example !== null && <Example line={example} />}
              </Pressable>
            )
          })}
        </View>
      )}
      {notify.value === undefined && <WhileLoading loaded={notify} />}
      {wantsSome && (permission === "undecided" || permission === "denied") && (
        <View style={{ gap: 14, marginTop: 24 }}>
          <Text color="soft" style={{ fontSize: 15, lineHeight: 21 }}>
            {permission === "denied" ? texts.off : texts.willAsk}
          </Text>
          {permission === "denied" ? (
            <MainButton label={face.openSettings} onPress={() => void Linking.openSettings()} />
          ) : (
            <MainButton label={common.continue} onPress={ask} />
          )}
        </View>
      )}
    </SettingsScreen>
  )
}

/** What the phone shows then. */
const Example = ({ line }: { line: string }) => (
  <On surface="white">
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginTop: 8,
        padding: 12,
        borderRadius: 16,
        backgroundColor: colors.white,
      }}
    >
      <Image
        accessible={false}
        source={require("../../assets/icon.png")}
        style={{ width: 38, height: 38, borderRadius: 9 }}
      />
      <View style={{ flex: 1 }}>
        <Text look="label" style={{ fontSize: 15, lineHeight: 20 }}>
          Tact
        </Text>
        <Text style={{ fontSize: 15, lineHeight: 20 }}>{line}</Text>
      </View>
    </View>
  </On>
)
