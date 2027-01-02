import { useAtomValue } from "@effect/atom-react"
import { useState } from "react"
import { myProfileAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { MatchesSheet } from "./MatchesSheet.tsx"

/**
 * The line in the settings, only to stop it, on any phone. Everything else about it stands where
 * the photos are.
 */
export function ComparingRow() {
  const { setting, mark, result } = useTexts().compare
  const matches = useAtomValue(myProfileAtom)?.matches
  const [opened, setOpened] = useState(false)
  if (!matches?.agreed) return null
  const count = matches.photos.length
  return (
    <>
      <Row
        title={setting.title}
        value={count === 0 ? result.nothing : mark.title(count)}
        onPress={() => setOpened(true)}
      />
      {opened && <MatchesSheet matches={matches} onClose={() => setOpened(false)} />}
    </>
  )
}
