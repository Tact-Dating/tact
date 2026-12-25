import type { Photo } from "@tact/api"
import { Linking, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Nobody } from "../ui/Person.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { On, useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import type { Look } from "./amThere.ts"
import type { useImHere } from "./useImHere.ts"

/** On the card of a date that is about to begin: "I'm here", and why that didn't count. */
export function ImHere({
  here,
  theyAre,
}: {
  here: ReturnType<typeof useImHere>
  theyAre: string | null
}) {
  const { dates } = useTexts()
  const { problem, looking, tap } = here
  return (
    <View style={{ gap: 14 }}>
      {theyAre !== null && <Text look="label">{theyAre}</Text>}
      {problem !== null && !looking && <NotHere problem={problem} />}
      <MainButton
        label={dates.imHere}
        waiting={looking && dates.looking}
        onPress={() => void tap()}
      />
    </View>
  )
}

/** Why the phone can't say that they are there. */
export function NotHere({ problem }: { problem: Exclude<Look, "here"> }) {
  const texts = useTexts()
  const { notThere, notAllowed, notSure } = texts.dates
  const said = { far: notThere, notAllowed, notSure }[problem]
  return (
    <On surface="paper">
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          paddingVertical: 12,
          paddingHorizontal: 14,
          borderRadius: 16,
          backgroundColor: colors.paper,
        }}
      >
        <Text look="strong">{said.title}</Text>
        <Text style={{ marginTop: 2, fontSize: 15, lineHeight: 22 }}>{said.text}</Text>
        {problem === "notAllowed" && (
          <LinkButton
            label={texts.face.openSettings}
            onPress={() => void Linking.openSettings()}
            style={{ paddingHorizontal: 0, alignSelf: "flex-start" }}
          />
        )}
      </View>
    </On>
  )
}

/** Who has come already. */
export function Faces({
  mine,
  theirs,
  name,
  theyAre,
}: {
  mine: Photo | null
  theirs: Photo | null
  name: string
  theyAre: boolean
}) {
  const { dates } = useTexts()
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        gap: 10,
        paddingTop: 16,
        borderTopWidth: 1,
        borderColor: "rgba(23,48,47,0.25)",
      }}
    >
      <Face photo={mine} text={dates.youAreHere} isHere />
      <Face
        photo={theirs}
        text={theyAre ? dates.theyAreHere(name) : dates.notHereYet(name)}
        isHere={theyAre}
      />
    </View>
  )
}

const SIZE = 50

function Face({ photo, text, isHere }: { photo: Photo | null; text: string; isHere: boolean }) {
  const { ground } = useSurface()
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View>
        <View
          style={{
            width: SIZE,
            height: SIZE,
            borderRadius: SIZE / 2,
            overflow: "hidden",
            backgroundColor: colors.mint,
            opacity: isHere ? 1 : 0.55,
          }}
        >
          {photo === null ? <Nobody color={colors.paper} /> : <PhotoView photo={photo} faceFirst />}
        </View>
        {isHere && (
          <View
            style={{
              position: "absolute",
              right: -7,
              bottom: -5,
              width: 28,
              height: 28,
              borderRadius: 14,
              borderWidth: 2,
              borderColor: ground,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.pine,
            }}
          >
            <Tick size={16} color={colors.white} />
          </View>
        )}
      </View>
      <Text look="label" style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>
        {text}
      </Text>
    </View>
  )
}
