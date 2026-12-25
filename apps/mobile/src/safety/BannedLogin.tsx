import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Rules } from "./Rules.tsx"
import { Words } from "./Words.tsx"

const ORDER = ["banned", "rules"] as const

/** For a login whose account was closed and then deleted, so there is nothing left to sign in to. */
export function BannedLogin({ onBack }: { onBack: () => void }) {
  const texts = useTexts()
  const [reading, setReading] = useState(false)
  return (
    <Slides order={ORDER} at={reading ? "rules" : "banned"}>
      {reading ? (
        <Rules onClose={() => setReading(false)} />
      ) : (
        <Screen onBack={onBack} surface="night" scene="night" topHeight={300}>
          <Words title={texts.closed.title} lines={[texts.problems.banned, texts.closed.gone]} />
          <BottomLink label={texts.rules.read} onPress={() => setReading(true)} />
        </Screen>
      )}
    </Slides>
  )
}
