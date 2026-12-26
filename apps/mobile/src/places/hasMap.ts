import { Platform, TurboModuleRegistry } from "react-native"

/**
 * Whether this phone can show a map. Without one, people write down where they want to meet.
 * Expo Go can't, and asking it for the map would stop the app. The map of a browser is made up,
 * see dev/TestMap.tsx.
 */
export const hasMap =
  Platform.OS === "web" ? __DEV__ : TurboModuleRegistry.get("MLRNMapViewModule") !== null
