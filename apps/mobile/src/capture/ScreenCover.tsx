import { useEffect, useState } from "react"
import { Keyboard, StyleSheet, View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Appear } from "../ui/Appear.tsx"
import { MainButton } from "../ui/Button.tsx"
import { Screen, ScreenCorner } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { HIDES, screenGuard } from "./screenGuard.ts"

/**
 * Keeps profiles and chats out of pictures of the screen. It lies over the app while someone
 * records it, and after a screenshot, until they go back.
 */
export function ScreenCover() {
  const { cover } = useTexts()
  const [recorded, setRecorded] = useState(false)
  const [tookOne, setTookOne] = useState(false)

  useEffect(() => {
    if (screenGuard === null) return
    const subscriptions = [
      screenGuard.addListener("onRecording", (event) => setRecorded(event.recorded)),
    ]
    screenGuard.isRecorded().then(setRecorded, () => undefined)
    if (HIDES) {
      subscriptions.push(screenGuard.addListener("onScreenshot", () => setTookOne(true)))
      screenGuard.hide(true).catch(() => undefined)
    }
    return () => {
      for (const subscription of subscriptions) subscription.remove()
      if (HIDES) screenGuard?.hide(false).catch(() => undefined)
    }
  }, [])

  const covered = recorded || tookOne
  useEffect(() => {
    if (covered) Keyboard.dismiss()
  }, [covered])

  if (!covered) return null
  return (
    // At once, because a recording runs already.
    <Appear still={recorded} style={StyleSheet.absoluteFill}>
      <View accessibilityViewIsModal style={{ flex: 1 }}>
        <ScreenCorner value={null}>
          <Screen surface="night" scene="night" topHeight={440}>
            <View style={{ gap: 14 }} accessibilityLiveRegion="assertive">
              <Text look="title" accessibilityRole="header">
                {recorded ? cover.recording : cover.screenshot}
              </Text>
              <Text look="lead" color="soft">
                {recorded ? cover.recordingText : cover.screenshotText}
              </Text>
            </View>
            {!recorded && <MainButton label={cover.back} onPress={() => setTookOne(false)} />}
          </Screen>
        </ScreenCorner>
      </View>
    </Appear>
  )
}
