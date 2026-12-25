import type { ReportReason } from "@tact/api"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Rules } from "./Rules.tsx"
import { Words } from "./Words.tsx"

const ORDER = ["banned", "rules"] as const

/** For a login whose account was closed and then deleted, so there is nothing left to sign in to. */
export function BannedLogin({ rule, onBack }: { rule: ReportReason | null; onBack: () => void }) {
  const texts = useTexts()
  const [reading, setReading] = useState(false)
  const { banned } = texts.problems
  const why = rule && `${texts.decision.about}: ${texts.decision.rules[rule]}`
  return (
    <Slides order={ORDER} at={reading ? "rules" : "banned"}>
      {reading ? (
        <Rules onClose={() => setReading(false)} />
      ) : (
        <Screen onBack={onBack} surface="night" scene="night" topHeight={300}>
          <Words
            title={texts.closed.title}
            lines={[banned, ...(why ? [why] : []), texts.closed.byEmail]}
          />
          <BottomLink label={texts.rules.read} onPress={() => setReading(true)} />
        </Screen>
      )}
    </Slides>
  )
}
