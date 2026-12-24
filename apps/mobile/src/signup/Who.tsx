import { MATCHING_CONSENT, type Matching, type Sex } from "@tact/api"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { MainButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, fonts, night } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

const ME: ReadonlyArray<[Sex, string]> = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["non-binary", "Non-binary"],
]
const THEM: ReadonlyArray<[Sex, string]> = [
  ["woman", "Women"],
  ["man", "Men"],
  ["non-binary", "Non-binary people"],
]

// The first sentence stands out. The words themselves are the ones in the privacy policy.
const [first = "", ...rest] = MATCHING_CONSENT.text.split(/(?<=\.) /)

export function Who({
  onBack,
  onDone,
}: {
  onBack: () => void
  onDone: (matching: Matching) => Promise<string | null>
}) {
  const [sex, setSex] = useState<Sex | null>(null)
  const [wantsToMeet, setWantsToMeet] = useState<ReadonlyArray<Sex>>([])
  const [agreed, setAgreed] = useState(false)
  const { waiting, problem, ask } = useAsk()
  const ready = sex !== null && wantsToMeet.length > 0 && agreed

  return (
    <Screen on="dark" onBack={onBack}>
      <View style={{ gap: 28 }}>
        <View style={{ gap: 12 }}>
          <Text look="big" color={night.text} accessibilityRole="header">
            You, and who you like
          </Text>
          <Text color={night.quiet}>
            We ask so that you only meet people who would like to meet you too.
          </Text>
        </View>
        <Tiles title="I am" options={ME} chosen={sex === null ? [] : [sex]} onPick={setSex} one />
        <Tiles
          title="I want to meet"
          options={THEM}
          chosen={wantsToMeet}
          onPick={(picked) =>
            setWantsToMeet((all) =>
              all.includes(picked) ? all.filter((each) => each !== picked) : [...all, picked],
            )
          }
        />
      </View>
      <View style={{ gap: 14 }}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: agreed }}
          aria-checked={agreed}
          onPress={() => setAgreed((before) => !before)}
          style={{
            flexDirection: "row",
            gap: 14,
            padding: 14,
            borderWidth: 1,
            borderColor: agreed ? colors.lilac : night.line,
            borderRadius: 20,
            backgroundColor: night.field,
          }}
        >
          <View
            style={{
              width: 28,
              height: 28,
              borderWidth: 2,
              borderColor: agreed ? colors.lilac : night.line,
              borderRadius: 9,
              backgroundColor: agreed ? colors.lilac : "transparent",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {agreed && <Tick />}
          </View>
          <Text look="small" color={night.text} style={{ flex: 1 }}>
            {first}{" "}
            <Text look="small" color={night.quiet}>
              {rest.join(" ")}
            </Text>
          </Text>
        </Pressable>
        <Text look="small" color={night.quiet}>
          Your profile shows your sex, but not who you want to meet.
        </Text>
        <Problem dark text={problem} />
        <MainButton
          label="Continue"
          on="dark"
          disabled={!ready || waiting}
          onPress={() =>
            sex !== null &&
            ask(() => onDone({ sex, wantsToMeet, consent: MATCHING_CONSENT.version }))
          }
        />
      </View>
    </Screen>
  )
}

function Tiles({
  title,
  options,
  chosen,
  onPick,
  one = false,
}: {
  title: string
  options: ReadonlyArray<[Sex, string]>
  chosen: ReadonlyArray<Sex>
  onPick: (picked: Sex) => void
  /** Only one can be chosen. */
  one?: boolean
}) {
  return (
    <View style={{ gap: 8 }} accessibilityRole={one ? "radiogroup" : undefined}>
      <Text look="strong" color={night.text}>
        {title}
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map(([value, label]) => {
          const on = chosen.includes(value)
          return (
            <Pressable
              key={value}
              accessibilityRole={one ? "radio" : "checkbox"}
              accessibilityState={{ checked: on }}
              aria-checked={on}
              onPress={() => onPick(value)}
              style={{
                flex: 1,
                minHeight: 52,
                paddingHorizontal: 8,
                paddingVertical: 6,
                borderWidth: 1,
                borderColor: on ? colors.lilac : night.tileLine,
                borderRadius: 26,
                backgroundColor: on ? colors.lilac : night.field,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                color={on ? colors.ink : night.text}
                style={{
                  fontFamily: fonts.strong,
                  fontSize: 15,
                  lineHeight: 18,
                  textAlign: "center",
                }}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
