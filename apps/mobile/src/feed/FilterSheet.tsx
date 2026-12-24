import { useAtomSet } from "@effect/atom-react"
import { FILTER_AGE, FILTER_DISTANCE, type Filters } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { FEED_KEY, PROFILE_KEY, TactApi } from "../api.ts"
import { Choices } from "../signup/Who.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SmallButton } from "../ui/Button.tsx"
import { RangeSlider } from "../ui/RangeSlider.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Slider } from "../ui/Slider.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

/** Never says how many people fit, because a small number would make Tact look empty. */
export function FilterSheet({
  filters,
  hasLocation,
  onLocation,
  onSaved,
  onClose,
}: {
  filters: Filters
  hasLocation: boolean
  onLocation: () => void
  onSaved: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [picked, setPicked] = useState(filters)
  const { minAge, maxAge, maxDistance, wantsToMeet } = picked
  const save = useAtomSet(TactApi.mutation("SetFilters"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  const ageWords = (age: number) => (age === FILTER_AGE.max ? `${age}+` : String(age))

  const distanceWords =
    maxDistance === FILTER_DISTANCE.max
      ? texts.filters.anyDistance
      : texts.filters.upTo(maxDistance)

  const show = async () => {
    const exit = await save({
      payload: { filters: picked },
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
        <View
          style={{
            minHeight: 24,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text look="label">{texts.filters.distance}</Text>
            {!hasLocation && (
              <Text look="small" color={colors.quiet}>
                {texts.location.title}
              </Text>
            )}
          </View>
          {hasLocation ? (
            <Text color={colors.soft}>{distanceWords}</Text>
          ) : (
            <SmallButton label={texts.common.continue} onPress={onLocation} />
          )}
        </View>
        {hasLocation && (
          <Slider
            label={texts.filters.distance}
            value={maxDistance}
            min={FILTER_DISTANCE.min}
            max={FILTER_DISTANCE.max}
            words={distanceWords}
            onChange={(maxDistance) => setPicked({ ...picked, maxDistance })}
          />
        )}
      </View>
      <View style={{ marginTop: 10 }}>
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
          onChange={([minAge, maxAge]) => setPicked({ ...picked, minAge, maxAge })}
        />
      </View>
      <View style={{ marginTop: 10, marginBottom: 20 }}>
        <Choices
          title={texts.who.them}
          options={texts.who.themOptions}
          chosen={wantsToMeet}
          onPick={(sex) =>
            setPicked({
              ...picked,
              wantsToMeet: wantsToMeet.includes(sex)
                ? wantsToMeet.filter((each) => each !== sex)
                : [...wantsToMeet, sex],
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
