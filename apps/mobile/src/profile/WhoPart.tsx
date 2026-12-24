import { useAtom, useAtomSet } from "@effect/atom-react"
import { NAME_LENGTH, nameProblem, type Sex } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { useBehind } from "../ahead.ts"
import { TactApi } from "../api.ts"
import { useSaving } from "../saving.ts"
import { sessionAtom } from "../session.ts"
import { Choices } from "../signup/Who.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { Field } from "../ui/Field.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

/** The answers from sign-up, to change them later. The consent already covers both. */
export function WhoPart({ profile: { details }, onBack, onDone, onTakenBack }: StepProps) {
  const texts = useTexts()
  const [session, setSession] = useAtom(sessionAtom)
  const saveName = useAtomSet(TactApi.mutation("SetName"), { mode: "promiseExit" })
  const known = session?.me.name ?? ""
  const [typed, setTyped] = useState(known)
  const [sex, setSex] = useState<Sex>(details.sex)
  const [wantsToMeet, setWantsToMeet] = useState(details.wantsToMeet)
  const [typing, setTyping] = useState(false)
  const behind = useBehind()
  const name = typed.trim().replace(/\s+/g, " ")
  const wrong = nameProblem(name)
  const note =
    wrong === null
      ? null
      : wrong === "length"
        ? texts.name.length(NAME_LENGTH.min, NAME_LENGTH.max)
        : texts.name[wrong]

  const showName = (name: string) =>
    setSession((session) => session && { ...session, me: { ...session.me, name } })
  const leave = useSaving({
    value: name,
    typing,
    wrong: note,
    save: (name) => {
      showName(name)
      return behind(
        () => saveName({ payload: { name } }),
        (saved) => saved || showName(known),
      )
    },
    onTakenBack,
  })
  return (
    <StepScreen
      title={texts.who.title}
      onBack={
        onBack &&
        (() => {
          leave()
          onBack()
        })
      }
      onDone={onDone}
      onTakenBack={onTakenBack}
      change={{ sex, wantsToMeet }}
      wrong={wantsToMeet.length === 0 ? texts.edit.pickOne : null}
      problem={note}
      above={
        <Text look="small" color={colors.quiet}>
          {texts.who.shown}
        </Text>
      }
    >
      <View style={{ gap: 26, marginTop: 26 }}>
        <View style={{ gap: 12 }}>
          <Text look="label">{texts.edit.name}</Text>
          <Field
            accessibilityLabel={texts.edit.name}
            value={typed}
            onChangeText={setTyped}
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            maxLength={NAME_LENGTH.max}
            autoComplete="off"
            autoCorrect={false}
            autoCapitalize="words"
          />
        </View>
        <Choices
          title={texts.who.me}
          options={texts.who.meOptions}
          chosen={[sex]}
          onPick={setSex}
          one
        />
        <Choices
          title={texts.who.them}
          options={texts.who.themOptions}
          chosen={wantsToMeet}
          onPick={(picked) =>
            setWantsToMeet(
              wantsToMeet.includes(picked)
                ? wantsToMeet.filter((each) => each !== picked)
                : [...wantsToMeet, picked],
            )
          }
        />
      </View>
    </StepScreen>
  )
}
