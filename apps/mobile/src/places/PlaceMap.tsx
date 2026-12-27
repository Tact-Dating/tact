import {
  Camera,
  type CameraRef,
  Map as LibreMap,
  type MapRef,
  Marker,
  type ViewStateChangeEvent,
} from "@maplibre/maplibre-react-native"
import type { Spot } from "@tact/api"
import { useImperativeHandle, useRef } from "react"
import { Linking, type NativeSyntheticEvent, Pressable, View } from "react-native"
import { HeartPin } from "../ui/icons.tsx"
import { EDGE } from "../ui/Paper.tsx"
import { Text } from "../ui/Text.tsx"
import { mapStyle } from "./mapStyle.ts"
import { nameAt } from "./nameAt.ts"
import type { PlaceMapProps } from "./placeMapProps.ts"

const FILL = { position: "absolute", inset: 0 } as const

/** Close enough to read the names of cafés. */
const CLOSE = 15.5
const CITY = 11.5

type LngLat = [longitude: number, latitude: number]
const pointOf = ({ latitude, longitude }: Spot): LngLat => [longitude, latitude]
const spotOf = ([longitude, latitude]: LngLat): Spot => ({ latitude, longitude })

/**
 * The same map on every phone: OpenStreetMap, in our colors. To pick a place, its middle is the
 * place, so the pin over it never moves. To look at one, it has a `pin` of its own.
 */
export function PlaceMap({ ref, start, onMove, pin }: PlaceMapProps) {
  const camera = useRef<CameraRef>(null)
  // Later changes would move the map while someone holds it.
  const first = useRef({ center: pointOf(start.spot), zoom: start.isClose ? CLOSE : CITY }).current
  const show = (spot: Spot) =>
    camera.current?.easeTo({ center: pointOf(spot), zoom: CLOSE, duration: 500 })
  const map = useRef<MapRef>(null)
  useImperativeHandle(ref, () => ({ show, nameAt: (spot) => nameAt(map.current, spot) }))
  const moved = ({ nativeEvent }: NativeSyntheticEvent<ViewStateChangeEvent>) =>
    onMove?.(spotOf(nativeEvent.center))

  return (
    <View style={FILL}>
      <LibreMap
        ref={map}
        mapStyle={mapStyle}
        style={FILL}
        // Only this one moves together with the screen that it is on.
        androidView="texture"
        attribution={false}
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        onRegionIsChanging={moved}
        onRegionDidChange={moved}
        onPress={({ nativeEvent }) => {
          if (pin === undefined) show(spotOf(nativeEvent.lngLat as LngLat))
        }}
      >
        <Camera ref={camera} initialViewState={first} minZoom={3} maxZoom={19} />
        {pin !== undefined && (
          <Marker lngLat={first.center}>
            <View accessible accessibilityLabel={pin}>
              <HeartPin />
            </View>
          </Marker>
        )}
      </LibreMap>
      <Credits />
    </View>
  )
}

/** Their licenses ask for these names on the map. */
const CREDITS = [
  ["OpenFreeMap", "https://openfreemap.org"],
  ["© OpenMapTiles", "https://www.openmaptiles.org/"],
  ["© OpenStreetMap", "https://www.openstreetmap.org/copyright"],
] as const

const Credits = () => (
  <View
    style={{
      position: "absolute",
      // The torn paper lies over the edge.
      bottom: EDGE + 2,
      right: 6,
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 6,
      borderRadius: 8,
      backgroundColor: "rgba(251,246,234,0.8)",
    }}
  >
    {CREDITS.map(([name, link]) => (
      <Pressable
        key={name}
        accessibilityRole="link"
        hitSlop={{ top: 14, bottom: 14 }}
        onPress={() => void Linking.openURL(link)}
      >
        <Text look="small" style={{ fontSize: 10, lineHeight: 16 }}>
          {name}
        </Text>
      </Pressable>
    ))}
  </View>
)
