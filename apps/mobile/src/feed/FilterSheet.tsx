import { FILTER_AGE, type Filters } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { hoursOrMinutes } from "../chat/timeLeft.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { Choices } from "../signup/Who.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { HoldsStill } from "../ui/HoldsStill.tsx"
import { RangeSlider } from "../ui/RangeSlider.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { DistanceFilter } from "./DistanceFilter.tsx"

/** Never says how many people fit, because a small number would make Tact look empty. */
export function FilterSheet({
  filters,
  hasLocation,
  moreAt,
  onLocation,
  onShow,
  onClose,
}: {
  filters: Filters
  hasLocation: boolean
  /** When others come, if they saw enough for a day. Null otherwise. */
  moreAt: number | null
  onLocation: () => Promise<boolean>
  onShow: (filters: Filters) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const [picked, setPicked] = useState(filters)
  const { blocked, note } = useNeedsInternet()
  const { minAge, maxAge, maxDistance, wantsToMeet } = picked
  const ageWords = (age: number) => (age === FILTER_AGE.max ? `${age}+` : String(age))

  return (
    <BottomSheet close={texts.filters.close} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {texts.filters.title}
      </Text>
      <View style={{ marginTop: 16 }}>
        <DistanceFilter
          value={maxDistance}
          hasLocation={hasLocation}
          onLocation={onLocation}
          onChange={(maxDistance) => setPicked({ ...picked, maxDistance })}
        />
      </View>
      <View style={{ marginTop: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text look="heading">{texts.filters.age}</Text>
          <Text look="label" style={{ fontSize: 15 }}>
            {texts.filters.ages(String(minAge), ageWords(maxAge))}
          </Text>
        </View>
        <HoldsStill>
          <RangeSlider
            labels={[texts.filters.youngest, texts.filters.oldest]}
            value={[minAge, maxAge]}
            min={FILTER_AGE.min}
            max={FILTER_AGE.max}
            words={ageWords}
            onChange={([minAge, maxAge]) => setPicked({ ...picked, minAge, maxAge })}
          />
        </HoldsStill>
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
      {moreAt !== null && (
        <Text color="soft" style={{ marginBottom: 12 }}>
          {texts.feed.fullText(hoursOrMinutes(moreAt - Date.now(), texts))} {texts.feed.onlyToday}
        </Text>
      )}
      {note}
      <MainButton
        label={texts.filters.show}
        disabled={wantsToMeet.length === 0 || blocked}
        onPress={() => onShow(picked)}
      />
    </BottomSheet>
  )
}
