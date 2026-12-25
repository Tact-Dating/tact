import Constants from "expo-constants"
import { Linking, Platform, View } from "react-native"
import { useTexts } from "./texts/useTexts.ts"
import { MainButton } from "./ui/Button.tsx"
import { Screen } from "./ui/Screen.tsx"
import { Text } from "./ui/Text.tsx"

const APP_STORE_ID = process.env.EXPO_PUBLIC_APP_STORE_ID

/** Where the new version is, or null in builds that didn't come from a store. */
const storeUrl = () => {
  if (Platform.OS === "ios") {
    return APP_STORE_ID ? `https://apps.apple.com/app/id${APP_STORE_ID}` : null
  }
  const id = Constants.expoConfig?.android?.package
  return Platform.OS === "android" && id
    ? `https://play.google.com/store/apps/details?id=${id}`
    : null
}

/** Instead of the whole app, once the server no longer talks to this version. */
export function UpdateNeeded() {
  const { update } = useTexts()
  const url = storeUrl()
  return (
    <Screen scene="sunrise" topHeight={400}>
      <View style={{ gap: 14 }}>
        <Text look="title" accessibilityRole="header">
          {update.title}
        </Text>
        <Text look="lead" color="soft">
          {update.text}
        </Text>
      </View>
      {url !== null && (
        <MainButton label={update.button} onPress={() => void Linking.openURL(url)} />
      )}
    </Screen>
  )
}
