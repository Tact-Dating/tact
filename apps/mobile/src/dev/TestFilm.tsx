import { useEffect } from "react"
import { Platform, View } from "react-native"
import { Text } from "../ui/Text.tsx"
import type { FilmSourceProps } from "../video/FilmCamera.tsx"

let picked: string | null = null

/** Stands in for the camera in a browser: a file from the computer is what was filmed. */
export function TestFilm({ filming, onFilmed }: FilmSourceProps) {
  useEffect(() => {
    if (!filming) return
    return () => {
      if (picked !== null) onFilmed(picked)
    }
  }, [filming, onFilmed])
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
      <Text>Test: pick what the camera sees</Text>
      {Platform.OS === "web" && (
        <input
          type="file"
          accept="video/mp4"
          onChange={({ target }) => {
            const file = target.files?.[0]
            picked = file ? URL.createObjectURL(file) : null
          }}
        />
      )}
    </View>
  )
}
