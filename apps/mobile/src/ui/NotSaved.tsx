import { useAtom } from "@effect/atom-react"
import { useEffect } from "react"
import { Pressable } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { notSavedAtom, toldAtom } from "../offline/outbox.ts"
import { Paper } from "./Paper.tsx"
import { Problem, Text } from "./Text.tsx"

const STAYS = 7000

/** Lies over every screen, because someone can be on another one when saving fails. */
export function NotSaved() {
  const insets = useSafeAreaInsets()
  const [problem, setProblem] = useAtom(notSavedAtom)
  const [told, setTold] = useAtom(toldAtom)
  const note = problem ?? told
  const setNote = problem === null ? setTold : setProblem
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
      }}
    >
      <Paper surface="paper" style={{ padding: 16 }}>
        {problem === null ? (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite">
            {note}
          </Text>
        ) : (
          <Problem text={note} />
        )}
      </Paper>
    </Pressable>
  )
}
