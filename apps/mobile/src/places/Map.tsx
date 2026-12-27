import type { ComponentType } from "react"
import { Platform } from "react-native"
import { hasMap } from "./hasMap.ts"
import { paper } from "./mapStyle.ts"
import type { PlaceMapProps } from "./placeMapProps.ts"

// Expo Go doesn't have what it needs and would stop at the start.
const PhoneMap: ComponentType<PlaceMapProps> | null =
  Platform.OS === "web" || !hasMap ? null : require("./PlaceMap.tsx").PlaceMap

const TestMap: ComponentType<PlaceMapProps> | null =
  __DEV__ && Platform.OS === "web" ? require("../dev/TestMap.tsx").TestMap : null

/** The map of this phone, if it has one. */
export const PlaceMap = PhoneMap ?? TestMap

/** The color of the land, before the map is there. */
export const MAP_GROUND = paper.ground
