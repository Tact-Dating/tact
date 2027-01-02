import type { ReportReason } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { ReadLegal } from "../legal/Legal.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Rules } from "./Rules.tsx"
import { Words } from "./Words.tsx"

const ORDER = ["banned", "rules", "terms"] as const

/** For a login whose account was closed and then deleted, so there is nothing left to sign in to. */
export function BannedLogin({ rule, onBack }: { rule: ReportReason | null; onBack: () => void }) {
  const texts = useTexts()
  const [reading, setReading] = useState<"rules" | "terms" | null>(null)
  const { banned } = texts.problems
  const why = rule && `${texts.decision.about}: ${texts.decision.rules[rule]}`
  return (
    <Slides order={ORDER} at={reading ?? "banned"}>
      {reading === "rules" ? (
        <Rules onClose={() => setReading(null)} />
      ) : reading === "terms" ? (
        <ReadLegal first="terms" onClose={() => setReading(null)} />
      ) : (
        <Screen onBack={onBack} surface="night" scene="night" topHeight={300}>
          <Words
            title={texts.closed.title}
            lines={[banned, ...(why ? [why] : []), texts.closed.byEmail]}
          />
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              columnGap: 28,
            }}
          >
            <BottomLink label={texts.rules.read} onPress={() => setReading("rules")} />
            <BottomLink label={texts.legal.terms} onPress={() => setReading("terms")} />
          </View>
        </Screen>
      )}
    </Slides>
  )
}
