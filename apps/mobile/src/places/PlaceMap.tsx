import type { Spot } from "@tact/api"
import { AppleMaps, type CameraMoveEvent, type Coordinates, GoogleMaps } from "expo-maps"
import { useImperativeHandle, useRef } from "react"
import { Platform } from "react-native"
import { EDGE } from "../ui/Paper.tsx"
import { colors } from "../ui/theme.ts"
import type { PlaceMapProps } from "./placeMapProps.ts"

const FILL = { position: "absolute", inset: 0 } as const

/** Close enough to read the names of cafés. */
const CLOSE = 16

const spotOf = ({ latitude, longitude }: Coordinates): Spot | null =>
  latitude === undefined || longitude === undefined ? null : { latitude, longitude }

/**
 * The map of the phone's maker. To pick a place, its middle is the place, so the pin over it
 * never moves. To look at one, it has a `pin` of its own.
 */
export function PlaceMap({ ref, start, onMove, pin }: PlaceMapProps) {
  const apple = useRef<AppleMaps.MapView>(null)
  const google = useRef<GoogleMaps.MapView>(null)
  // Later changes would move the map while someone holds it.
  const camera = useRef({ coordinates: start.spot, zoom: start.isClose ? CLOSE : 12 }).current
  const show = (spot: Spot) => {
    const there = { coordinates: spot, zoom: CLOSE }
    // Another one can come before it is there, which is no trouble.
    void apple.current?.setCameraPosition(there)
    google.current?.setCameraPosition({ ...there, duration: 500 }).catch(() => undefined)
  }
  useImperativeHandle(ref, () => ({ show }))
  const move = ({ coordinates }: CameraMoveEvent) => {
    const spot = spotOf(coordinates)
    if (spot !== null) onMove?.(spot)
  }
  const goTo = ({ coordinates }: { coordinates: Coordinates }) => {
    const spot = spotOf(coordinates)
    if (spot !== null && pin === undefined) show(spot)
  }

  const marker = pin !== undefined && { coordinates: camera.coordinates, title: pin }

  if (Platform.OS === "ios") {
    return (
      <AppleMaps.View
        ref={apple}
        style={FILL}
        cameraPosition={camera}
        {...(marker && {
          markers: [{ ...marker, systemImage: "heart.fill", tintColor: colors.brick }],
        })}
        colorScheme={AppleMaps.MapColorScheme.LIGHT}
        uiSettings={{
          compassEnabled: false,
          myLocationButtonEnabled: false,
          togglePitchEnabled: false,
        }}
        onCameraMove={move}
        onMapClick={goTo}
      />
    )
  }
  return (
    <GoogleMaps.View
      ref={google}
      style={FILL}
      cameraPosition={camera}
      {...(marker && { markers: [marker] })}
      colorScheme={GoogleMaps.MapColorScheme.LIGHT}
      // Google wants its name to be seen, and the torn paper lies over the edge. The same above
      // keeps the middle in the middle.
      contentPadding={{ top: EDGE, bottom: EDGE }}
      uiSettings={{
        compassEnabled: false,
        mapToolbarEnabled: false,
        myLocationButtonEnabled: false,
        rotationGesturesEnabled: false,
        tiltGesturesEnabled: false,
        zoomControlsEnabled: false,
      }}
      onCameraMove={move}
      onMapClick={goTo}
      // Without its name, because nobody may keep what Google's map says.
      onPOIClick={goTo}
    />
  )
}
