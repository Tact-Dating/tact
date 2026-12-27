import type { Move } from "@tact/api"
import { useEffect, useRef } from "react"
import { View } from "react-native"
import type { Check, Look } from "../face/moves.ts"
import { TestButton } from "../ui/Button.tsx"

const FAR: Look = { faces: 1, size: 0.4, offCenter: 0, turn: 0, tilt: 0, smile: 0, eyes: 1 }
const REST: Look = { ...FAR, size: 0.7 }
const TOO_CLOSE: Look = { ...FAR, size: 1.1 }
const NOBODY: Look = { ...FAR, faces: 0 }

const DOING: Record<Move, Partial<Look>> = {
  left: { turn: 35 },
  right: { turn: -35 },
  up: { tilt: 15 },
  down: { tilt: -15 },
  smile: { smile: 1 },
  blink: { eyes: 0 },
}

/**
 * Someone in front of a camera that isn't there. It sends the same numbers as the
 * real one, so the check itself is not skipped.
 */
export function TestFace({ check, onLook }: { check: Check | null; onLook: (look: Look) => void }) {
  const look = useRef(FAR)
  /** What comes next, and for how many looks. */
  const plan = useRef<Array<[Look, number]>>([])

  useEffect(() => {
    const timer = setInterval(() => {
      const [now] = plan.current
      if (now !== undefined) {
        look.current = now[0]
        now[1] -= 1
        if (now[1] <= 0) plan.current.shift()
      }
      onLook(look.current)
    }, 50)
    return () => clearInterval(timer)
  }, [onLook])

  if (check === null) return null
  const move = check.step === "moving" ? check.moves[check.done] : undefined
  const doIt = () => {
    if (move === undefined) plan.current = [[REST, 1]]
    else {
      const moved: [Look, number] = [{ ...REST, ...DOING[move] }, move === "blink" ? 3 : 8]
      const once: Array<[Look, number]> = [[REST, 3], moved, [REST, 3]]
      const twice = once.map(([look, times]): [Look, number] => [look, times])
      plan.current = move === "blink" ? [...once, ...twice] : once
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <TestButton label="Test: do this" onPress={doIt} />
      <TestButton
        label="Test: come too close"
        onPress={() => {
          plan.current = [[TOO_CLOSE, 1]]
        }}
      />
      <TestButton
        label="Test: leave the circle"
        onPress={() => {
          plan.current = [[NOBODY, 1]]
        }}
      />
    </View>
  )
}
