import { useEffect } from "react"
import { AppState } from "react-native"

/** Runs when someone comes back to the app. Phones cut connections in between. */
export const useOnReturn = (action: () => void) => {
  useEffect(() => {
    let away = false
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") away = true
      if (state === "active" && away) {
        away = false
        action()
      }
    })
    return () => subscription.remove()
  }, [action])
}
