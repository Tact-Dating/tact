import type { Photo, PhotoId } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { photoPlaces } from "../profile/photoPlaces.ts"
import { useTexts } from "../texts/useTexts.ts"
import { FaceMatches } from "../ui/icons.tsx"
import { Frame } from "../ui/Paper.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { Mark } from "./Mark.tsx"
import { Note } from "./Note.tsx"

export interface Unmatched {
  readonly id: PhotoId
  /** Its number on the profile. */
  readonly photo: number
  readonly noFace: boolean
}

const TILTS = [-2, 2.5, -1.5]

/** What the phone found out. The server doesn't know this about photos without a match. */
export function Result({
  photos,
  matched,
  unmatched,
  onLeave,
  onPhotos,
}: {
  photos: ReadonlyArray<Photo>
  matched: ReadonlyArray<PhotoId>
  unmatched: ReadonlyArray<Unmatched>
  onLeave: () => void
  onPhotos: () => void
}) {
  const texts = useTexts()
  const { result, matches, unmatched: noMatch } = texts.compare
  const [width, setWidth] = useState(0)
  const [kept, setKept] = useState(0)
  const places = photoPlaces(width)
  const about = unmatched[kept]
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
                  <Frame seed={at * 5 + 3} tilt={TILTS[at] ?? 0} style={{ flex: 1 }}>
                    <PhotoView photo={photo} label={texts.photos.one(at + 1)} />
                    {(isMatch || unmatched.some(({ id }) => id === photo.id)) && (
                      <View style={{ position: "absolute", left: 6, bottom: 6 }}>
                        <Mark matches={isMatch} label={isMatch ? matches : noMatch} />
                      </View>
                    )}
                  </Frame>
                </View>
              )
            })}
        </View>
        {about && (
          <Note
            title={(about.noFace ? result.noFace : result.noMatch)(about.photo)}
            text={result.tip}
            first={{ label: result.keep, onPress: () => setKept(kept + 1) }}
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
