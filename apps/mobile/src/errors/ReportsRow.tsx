import { useState, useSyncExternalStore } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { AskForReports } from "./AskForReports.tsx"
import { reports } from "./notice.ts"

/** The line in the settings. It asks the same question again. */
export function ReportsRow() {
  const { reports: texts } = useTexts()
  const allowed = useSyncExternalStore(reports.onChange, reports.allowed, reports.allowed)
  const [opened, setOpened] = useState(false)
  return (
    <>
      <Row
        title={texts.title}
        value={allowed === "yes" ? texts.on : texts.off}
        onPress={() => setOpened(true)}
      />
      {opened && <AskForReports onClose={() => setOpened(false)} />}
    </>
  )
}
