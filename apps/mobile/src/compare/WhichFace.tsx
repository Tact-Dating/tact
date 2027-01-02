import { Image } from "expo-image"
import { Pressable, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { SecondButton } from "../ui/Button.tsx"
import { Frame } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import type { Box, Seen } from "./comparer.ts"

const SIZE = { width: 150, height: 176 }
const TILTS = [-1.6, 1.4, 1, -1.2]
/** Nobody is one of more people than this without being tiny. */
const MOST = 6

/** A photo with several people. Only the face that its owner taps is looked at any further. */
export function WhichFace({
  uri,
  seen,
  photo,
  onPick,
  onSkip,
  onBack,
}: {
  uri: string
  seen: Seen
  /** Its number on the profile. */
  photo: number
  onPick: (face: Box) => void
  onSkip: () => void
  onBack: () => void
}) {
  const texts = useTexts()
  const { which } = texts.compare
  return (
    <Screen onBack={onBack}>
      <View style={{ gap: 12, marginTop: 4 }}>
        <Text look="title" accessibilityRole="header">
          {which.title}
        </Text>
        <Text look="lead" color="soft">
          {which.text(photo)}
        </Text>
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 16,
            marginTop: 20,
          }}
        >
          {seen.faces.slice(0, MOST).map((face, at) => (
            <Pressable
              key={`${face.x} ${face.y}`}
              accessibilityRole="button"
              accessibilityLabel={which.face(at + 1)}
              onPress={() => onPick(face)}
              style={({ pressed }) => ({ ...SIZE, opacity: pressed ? 0.7 : 1 })}
            >
              <Frame seed={at * 5 + 3} tilt={TILTS[at % TILTS.length] ?? 0} style={{ flex: 1 }}>
                <FaceIn uri={uri} seen={seen} face={face} />
              </Frame>
            </Pressable>
          ))}
        </View>
      </View>
      <SecondButton label={which.skip} onPress={onSkip} />
    </Screen>
  )
}

/** So much of the place is the face. The rest is around it. */
const FILLS = 0.6

/** Shows one part of a picture. The frame cuts off the rest. */
function FaceIn({ uri, seen, face }: { uri: string; seen: Seen; face: Box }) {
  const scale = Math.max(
    (SIZE.height * FILLS) / (face.height * seen.height),
    // The place is never empty at the sides.
    SIZE.width / seen.width,
    SIZE.height / seen.height,
  )
  const width = seen.width * scale
  const height = seen.height * scale
  const from = (middle: number, whole: number, room: number) =>
    Math.min(0, Math.max(room - whole, room / 2 - middle * whole))
  return (
    <Image
      source={{ uri }}
      cachePolicy="none"
      accessible={false}
      style={{
        position: "absolute",
        width,
        height,
        left: from(face.x + face.width / 2, width, SIZE.width),
        top: from(face.y + face.height / 2, height, SIZE.height),
      }}
    />
  )
}
