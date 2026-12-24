import { useAtom } from "@effect/atom-react"
import { useEffect } from "react"
import { Pressable } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { notSavedAtom } from "../ahead.ts"
import { Problem } from "./Text.tsx"
import { colors } from "./theme.ts"

const STAYS = 7000

/** Lies over every screen, because someone can be on another one when saving fails. */
export function NotSaved() {
  const insets = useSafeAreaInsets()
  const [note, setNote] = useAtom(notSavedAtom)
  useEffect(() => {
    if (note === null) return
    const timer = setTimeout(() => setNote(null), STAYS)
    return () => clearTimeout(timer)
  }, [note, setNote])
  if (note === null) return null
  return (
    <Pressable
      onPress={() => setNote(null)}
      style={{
        position: "absolute",
        top: insets.top + 8,
        left: 24,
        right: 24,
        padding: 14,
        borderRadius: 18,
        backgroundColor: colors.notice,
      }}
    >
      <Problem text={note} />
    </Pressable>
  )
}
