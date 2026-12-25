import { requireOptionalNativeModule } from "expo"
import { Platform } from "react-native"

/**
 * Whether this phone can show a map. Without one, people write down where they want to meet.
 * Google's map stops the app when there is no key for it, see plugins/maps.js, and Apple's
 * needs iOS 17. Expo Go has neither. The map of a browser is made up, see dev/TestMap.tsx.
 */
export const hasMap =
  Platform.OS === "web"
    ? __DEV__
    : requireOptionalNativeModule("ExpoMaps") !== null &&
      (Platform.OS === "ios"
        ? Number.parseInt(String(Platform.Version), 10) >= 17
        : Boolean(process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY))
