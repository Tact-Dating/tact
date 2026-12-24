import { useEffect } from "react"
import { BackHandler, Platform } from "react-native"

/** Android's back button, for steps that are not screens of the router. */
export const useBack = (goBack: (() => void) | undefined) => {
  useEffect(() => {
    if (goBack === undefined || Platform.OS !== "android") return
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      goBack()
      return true
    })
    return () => subscription.remove()
  }, [goBack])
}
