import { useAtomSet } from "@effect/atom-react"
import { FILTER_AGE, type Filters } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { FEED_KEY, PROFILE_KEY, TactApi } from "../api.ts"
import { Choices } from "../signup/Who.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { RangeSlider } from "../ui/RangeSlider.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

/** Never says how many people fit, because a small number would make Tact look empty. */
export function FilterSheet({
  filters,
  onSaved,
  onClose,
}: {
  filters: Filters
  onSaved: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [{ minAge, maxAge, wantsToMeet }, setPicked] = useState(filters)
  const save = useAtomSet(TactApi.mutation("SetFilters"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  const ageWords = (age: number) => (age === FILTER_AGE.max ? `${age}+` : String(age))

  const show = async () => {
    const exit = await save({
      payload: { filters: { minAge, maxAge, wantsToMeet } },
      reactivityKeys: [FEED_KEY, PROFILE_KEY],
    })
    if (exit._tag === "Success") onSaved()
    return problemOf(exit, texts)
  }
  return (
    <BottomSheet close={texts.filters.close} onClose={onClose}>
      <Text look="title" accessibilityRole="header">
        {texts.filters.title}
      </Text>
      <View style={{ marginTop: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text look="label">{texts.filters.age}</Text>
          <Text color={colors.soft}>{texts.filters.ages(String(minAge), ageWords(maxAge))}</Text>
        </View>
        <RangeSlider
          labels={[texts.filters.youngest, texts.filters.oldest]}
          value={[minAge, maxAge]}
          min={FILTER_AGE.min}
          max={FILTER_AGE.max}
          words={ageWords}
          onChange={([minAge, maxAge]) => setPicked({ minAge, maxAge, wantsToMeet })}
        />
      </View>
      <View style={{ marginTop: 10, marginBottom: 20 }}>
        <Choices
          title={texts.who.them}
          options={texts.who.themOptions}
          chosen={wantsToMeet}
          onPick={(picked) =>
            setPicked({
              minAge,
              maxAge,
              wantsToMeet: wantsToMeet.includes(picked)
                ? wantsToMeet.filter((each) => each !== picked)
                : [...wantsToMeet, picked],
            })
          }
        />
      </View>
      <Problem text={problem} />
      <MainButton
        label={texts.filters.show}
        disabled={waiting || wantsToMeet.length === 0}
        onPress={() => ask(show)}
      />
    </BottomSheet>
  )
}
