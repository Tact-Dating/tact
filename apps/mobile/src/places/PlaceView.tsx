import type { ChatDate, Spot } from "@tact/api"
import { useRef } from "react"
import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { longWhen } from "../dates/days.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { Clock } from "../ui/Clock.tsx"
import { CoverScreen } from "../ui/CoverScreen.tsx"
import { CornerPlace, PictureButton } from "../ui/icons.tsx"
import { EDGE, TornEdge } from "../ui/Paper.tsx"
import { bottomSpace } from "../ui/space.ts"
import { On } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { MAP_GROUND, PlaceMap } from "./Map.tsx"
import { OpenInMaps } from "./OpenInMaps.tsx"
import type { PlaceMapHandle } from "./placeMapProps.ts"

/** Where they meet, on a map over the whole screen. Nothing can be changed here. */
export function PlaceView({
  date: { place, startsAt },
  spot,
  onBack,
}: {
  date: Pick<ChatDate, "place" | "startsAt">
  spot: Spot
  onBack: () => void
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const now = useNow()
  const map = useRef<PlaceMapHandle>(null)
  return (
    <CoverScreen onBack={onBack}>
      <On surface="paper">
        <Clock color="dark" />
        <View style={{ flex: 1, backgroundColor: MAP_GROUND }}>
          <View style={{ flex: 1 }}>
            {PlaceMap && <PlaceMap ref={map} start={{ spot, isClose: true }} pin={place} />}
          </View>
          <View style={{ backgroundColor: colors.paper }}>
            <TornEdge color={colors.paper} style={{ top: 1 - EDGE }} />
            <View
              style={{
                width: "100%",
                maxWidth: 480,
                alignSelf: "center",
                paddingTop: 18,
                paddingHorizontal: 24,
                paddingBottom: bottomSpace(insets),
              }}
            >
              <Text look="label" style={{ fontSize: 15 }}>
                {longWhen(startsAt, now, texts)}
              </Text>
              <Text
                look="step"
                accessibilityRole="header"
                numberOfLines={2}
                style={{ marginTop: 4, marginBottom: 18 }}
              >
                {place || texts.dates.pinned}
              </Text>
              <OpenInMaps name={place} spot={spot}>
                {(open) => <MainButton label={texts.dates.openMaps} onPress={open} />}
              </OpenInMaps>
            </View>
          </View>
          <CornerPlace>
            <PictureButton strong icon="back" label={texts.common.back} onPress={onBack} />
          </CornerPlace>
        </View>
      </On>
    </CoverScreen>
  )
}
