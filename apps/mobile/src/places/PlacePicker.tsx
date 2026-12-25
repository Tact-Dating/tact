import { metersBetween, type Spot, spotIn, squareOf } from "@tact/api"
import * as Location from "expo-location"
import { type ComponentType, useEffect, useRef, useState } from "react"
import { Keyboard, Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Clock } from "../ui/Clock.tsx"
import { CoverScreen } from "../ui/CoverScreen.tsx"
import { CornerPlace, HeartPin, PictureButton } from "../ui/icons.tsx"
import { EDGE, TornEdge } from "../ui/Paper.tsx"
import { BACK_TOP, bottomSpace } from "../ui/space.ts"
import { On, useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, fonts } from "../ui/theme.ts"
import type { Suggestion } from "./findPlaces.ts"
import { hasMap } from "./hasMap.ts"
import { asPlace, type PickedPlace } from "./pickedPlace.ts"
import type { PlaceMapHandle, PlaceMapProps } from "./placeMapProps.ts"
import { useNameAt, useSearch } from "./useSearch.ts"

// Expo Go doesn't have what it needs and would stop at the start.
const PhoneMap: ComponentType<PlaceMapProps> | null =
  Platform.OS === "web" || !hasMap ? null : require("./PlaceMap.tsx").PlaceMap

const TestMap: ComponentType<PlaceMapProps> | null =
  __DEV__ && Platform.OS === "web" ? require("../dev/TestMap.tsx").TestMap : null

const PlaceMap = PhoneMap ?? TestMap

/** The middle of Warsaw, where Tact starts. */
const FIRST: Spot = { latitude: 52.2319, longitude: 21.0067 }

/** The map stands still for so long before anybody looks up what is there. */
const STILL = 450
/** Maps don't stop exactly where they were told to. In meters. */
const SAME = 12

/**
 * Only if they share it already. Nobody is asked for that here. The maker of the map learns
 * what it shows, so it begins in the middle of a square a kilometer wide, not where they are.
 */
const aroundHere = async (): Promise<Spot | null> => {
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return null
    const known = await Location.getLastKnownPositionAsync()
    return known && spotIn(squareOf(known.coords.latitude, known.coords.longitude))
  } catch {
    return null
  }
}

/** A map over the whole screen. What is under the pin is the place. */
export function PlacePicker(props: {
  /** The one they have so far. */
  readonly place: PickedPlace | null
  readonly onPick: (place: PickedPlace | null) => void
  readonly onBack: () => void
}) {
  return (
    <CoverScreen onBack={props.onBack}>
      <On surface="paper">
        <Clock color="dark" />
        <Picker {...props} />
      </On>
    </CoverScreen>
  )
}

function Picker({
  place: before,
  onPick,
  onBack,
}: {
  place: PickedPlace | null
  onPick: (place: PickedPlace | null) => void
  onBack: () => void
}) {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const map = useRef<PlaceMapHandle>(null)
  const [start, setStart] = useState(before?.spot ? { spot: before.spot, isClose: true } : null)
  const middle = useRef(start?.spot ?? FIRST)
  const [place, setPlace] = useState(before?.spot ? before : null)
  const [text, setText] = useState(before?.spot ? "" : (before?.name ?? ""))
  const [searching, setSearching] = useState(false)
  const nameAt = useNameAt()
  const found = useSearch(searching ? text : "", middle)

  useEffect(() => {
    if (start !== null) return
    let isGone = false
    void aroundHere().then((spot) => {
      if (isGone) return
      middle.current = spot ?? FIRST
      setStart({ spot: middle.current, isClose: spot !== null })
    })
    return () => {
      isGone = true
    }
  }, [start])

  /** What the map was told to show, so that only a finger changes the place. */
  const shown = useRef<Spot | null>(start?.spot ?? null)
  const still = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(still.current), [])
  const moved = (spot: Spot) => {
    middle.current = spot
    clearTimeout(still.current)
    still.current = setTimeout(async () => {
      // The first time it only says where it started.
      shown.current ??= spot
      if (metersBetween(shown.current, spot) < SAME) return
      shown.current = spot
      const name = await nameAt(spot)
      // They went on meanwhile.
      if (shown.current !== spot) return
      setPlace({ name: asPlace(name ?? "") || texts.dates.pinned, spot })
    }, STILL)
  }

  const show = ({ name, spot }: { name: string; spot: Spot }) => {
    clearTimeout(still.current)
    shown.current = spot
    setPlace({ name: asPlace(name), spot })
    map.current?.show(spot)
  }
  const stopSearching = () => {
    setSearching(false)
    Keyboard.dismiss()
  }
  const pick = (suggestion: Suggestion) => {
    stopSearching()
    setText("")
    show(suggestion)
  }
  const typed = asPlace(text)

  return (
    <View style={{ flex: 1, backgroundColor: MAP_GROUND }}>
      <View style={{ flex: 1 }}>
        {start !== null && PlaceMap && <PlaceMap ref={map} start={start} onMove={moved} />}
        <View
          style={{
            position: "absolute",
            inset: 0,
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <HeartPin />
        </View>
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
            {texts.dates.whereToMeet}
          </Text>
          {place !== null && (
            <Text
              look="step"
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              numberOfLines={2}
              style={{ marginTop: 4 }}
            >
              {place.name}
            </Text>
          )}
          <Text style={{ marginTop: 8, marginBottom: 18 }}>
            {place === null ? texts.dates.findPlace : texts.dates.bothShow}
          </Text>
          <View style={{ gap: 8 }}>
            <MainButton
              label={texts.dates.meetHere}
              disabled={place === null}
              onPress={() => onPick(place)}
            />
            <BottomLink label={texts.dates.withoutPlace} onPress={() => onPick(null)} />
          </View>
        </View>
      </View>
      {searching && (
        <Pressable
          accessible={false}
          aria-hidden
          tabIndex={-1}
          onPress={stopSearching}
          style={{ position: "absolute", inset: 0 }}
        />
      )}
      <View
        style={{
          position: "absolute",
          top: insets.top + BACK_TOP - 2,
          left: 72,
          right: 16,
          gap: 8,
        }}
      >
        <TextInput
          accessibilityLabel={texts.dates.searchPlace}
          placeholder={texts.dates.searchPlace}
          placeholderTextColor="#4C6361"
          selectionColor={colors.pine}
          keyboardAppearance="light"
          autoCorrect={false}
          returnKeyType="search"
          value={text}
          onChangeText={setText}
          onFocus={() => setSearching(true)}
          style={{
            height: 48,
            paddingHorizontal: 18,
            borderRadius: 24,
            backgroundColor: colors.paper,
            boxShadow: SHADOW,
            color: colors.ink,
            fontFamily: fonts.text,
            fontSize: 16,
            outlineStyle: "solid",
            outlineWidth: 0,
          }}
        />
        {searching && typed !== "" && (
          <View style={{ borderRadius: 20, backgroundColor: colors.paper, boxShadow: SHADOW }}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 290, borderRadius: 20 }}
            >
              {found.places.map((each) => (
                <Found
                  key={`${each.name} ${each.spot.latitude} ${each.spot.longitude}`}
                  name={each.name}
                  address={each.address}
                  onPress={() => pick(each)}
                />
              ))}
              <Found
                last
                name={texts.dates.onlyName(typed)}
                onPress={() => onPick({ name: typed, spot: null })}
              />
            </ScrollView>
            {found.fromServer && <Credit />}
          </View>
        )}
      </View>
      <CornerPlace>
        <PictureButton light icon="back" label={texts.common.back} onPress={onBack} />
      </CornerPlace>
    </View>
  )
}

/** The color of the land, before the map is there. */
const MAP_GROUND = "#F1E5CB"
const SHADOW = "0 3px 8px rgba(10,30,27,0.3)"

/** Both ask to be named next to what was found, with these links. */
function Credit() {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 6, paddingHorizontal: 18 }}>
      <CreditLink text="Powered by Geoapify" to="https://www.geoapify.com/" />
      <CreditLink text="© OpenStreetMap" to="https://www.openstreetmap.org/copyright" />
    </View>
  )
}

const CreditLink = ({ text, to }: { text: string; to: string }) => (
  <Pressable
    accessibilityRole="link"
    onPress={() => void Linking.openURL(to)}
    style={{ minHeight: 44, justifyContent: "center" }}
  >
    <Text look="small" color="soft" style={{ fontSize: 13 }}>
      {text}
    </Text>
  </Pressable>
)

function Found({
  name,
  address = "",
  last = false,
  onPress,
}: {
  name: string
  address?: string
  last?: boolean
  onPress: () => void
}) {
  const { line } = useSurface()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        justifyContent: "center",
        paddingVertical: 9,
        paddingHorizontal: 18,
        borderBottomWidth: last ? 0 : 1,
        borderColor: line,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text look="label" numberOfLines={2} style={{ fontSize: 15 }}>
        {name}
      </Text>
      {address !== "" && (
        <Text look="small" color="soft" numberOfLines={1}>
          {address}
        </Text>
      )}
    </Pressable>
  )
}
