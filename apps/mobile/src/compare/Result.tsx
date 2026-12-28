import { useAtom } from "@effect/atom-react"
import type { MyProfile } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { PhotoFrame } from "../profile/PhotoFrame.tsx"
import { photoPlaces } from "../profile/photoPlaces.ts"
import { useTexts } from "../texts/useTexts.ts"
import { FaceMatches } from "../ui/icons.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { comparisonAtom } from "./atoms.ts"
import { unmatchedOf } from "./comparison.ts"
import { Mark } from "./Mark.tsx"
import { Note } from "./Note.tsx"

/** What the phone found out. The server doesn't know this about photos without a match. */
export function Result({
  profile: { photos, matches },
  onLeave,
  onPhotos,
}: {
  profile: MyProfile
  onLeave: () => void
  onPhotos: () => void
}) {
  const texts = useTexts()
  const { result, matches: same, unmatched: noMatch } = texts.compare
  const [{ candidates, kept }, change] = useAtom(comparisonAtom)
  const [width, setWidth] = useState(0)
  const matched = matches?.photos ?? []
  const unmatched = unmatchedOf(candidates, matched)
  const places = photoPlaces(width)
  const about = unmatched.find(({ id }) => !kept.includes(id))
  const count = matched.length
  return (
    <Screen onBack={onLeave}>
      <View style={{ marginTop: 4 }}>
        <Text look="title" accessibilityRole="header">
          {result.title(count)}
        </Text>
        <View
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          style={{ marginTop: 24, height: places[0]?.height }}
        >
          {width > 0 &&
            photos.map((photo, at) => {
              const { x, y, ...size } = places[at] ?? { x: 0, y: 0, width: 0, height: 0 }
              const isMatch = matched.includes(photo.id)
              return (
                <View key={photo.id} style={{ position: "absolute", left: x, top: y, ...size }}>
                  <PhotoFrame at={at}>
                    <PhotoView photo={photo} label={texts.photos.one(at + 1)} />
                    {(isMatch || unmatched.some(({ id }) => id === photo.id)) && (
                      <View style={{ position: "absolute", left: 6, bottom: 6 }}>
                        <Mark matches={isMatch} label={isMatch ? same : noMatch} />
                      </View>
                    )}
                  </PhotoFrame>
                </View>
              )
            })}
        </View>
        {about && (
          <Note
            title={(about.face === null ? result.noFace : result.noMatch)(about.photo)}
            text={result.tip}
            first={{ label: result.keep, onPress: () => change({ kept: [...kept, about.id] }) }}
            second={{ label: result.another, onPress: onPhotos }}
          />
        )}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {count > 0 && <FaceMatches color={colors.butter} size={28} />}
        <Text color="soft" style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
          {count === 0 ? result.onlyYou : result.others(count)}
        </Text>
      </View>
    </Screen>
  )
}
