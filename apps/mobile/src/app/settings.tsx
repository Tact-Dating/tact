import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { hasWithdrawn } from "@tact/api"
import { useRouter } from "expo-router"
import { useState } from "react"
import { listLogins } from "../account/changes.ts"
import { DeleteAccount } from "../account/DeleteAccount.tsx"
import { useLeave } from "../account/useLeave.ts"
import { loginsAtom, TactApi } from "../api.ts"
import { ComparingRow } from "../compare/ComparingRow.tsx"
import { ReportsRow } from "../errors/ReportsRow.tsx"
import { FaceCheckRow } from "../face/FaceCheckRow.tsx"
import { SeenByRow } from "../feed/SeenByRow.tsx"
import { NotifyRow } from "../notifications/NotifyRow.tsx"
import { NOTIFIES } from "../notifications/phone.ts"
import { BlockedRow } from "../safety/BlockedRow.tsx"
import { sessionAtom } from "../session.ts"
import { languageNames } from "../texts/languages.ts"
import { pickedLanguageAtom, useTexts } from "../texts/useTexts.ts"
import { Row } from "../ui/Row.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { useLoaded } from "../useLoaded.ts"

export default function Settings() {
  const router = useRouter()
  const texts = useTexts()
  const picked = useAtomValue(pickedLanguageAtom)
  const { value: logins, failed } = useLoaded(loginsAtom, { fresh: true })
  const signOut = useAtomSet(TactApi.mutation("SignOut"))
  const session = useAtomValue(sessionAtom)
  const leave = useLeave()
  const [deleting, setDeleting] = useState(false)
  const withdrawn = session !== null && hasWithdrawn(session.me)
  return (
    <SettingsScreen title={texts.settings.title}>
      {!withdrawn && <SeenByRow />}
      {!withdrawn && NOTIFIES && <NotifyRow />}
      <Row
        title={texts.logins.title}
        loading={logins === undefined && !failed}
        value={listLogins(logins ?? [], texts) || " "}
        onPress={() => router.push("/logins")}
      />
      <FaceCheckRow />
      {!withdrawn && <ComparingRow />}
      {!withdrawn && <BlockedRow />}
      <Row
        title={texts.consent.title}
        value={withdrawn ? texts.consent.isWithdrawn : texts.consent.isGiven}
        onPress={() => router.push("/consent")}
      />
      <Row
        title={texts.language.title}
        value={picked === null ? texts.language.asPhone : languageNames[picked]}
        onPress={() => router.push("/language")}
      />
      <ReportsRow />
      <Row title={texts.pages.how} onPress={() => router.push("/how-it-works")} />
      <Row title={texts.legal.terms} onPress={() => router.push("/terms")} />
      <Row title={texts.legal.privacy} onPress={() => router.push("/privacy")} />
      <Row title={texts.legal.licenses} onPress={() => router.push("/licenses")} />
      <Row
        title={texts.settings.signOut}
        value={texts.settings.signOutText}
        onPress={() => {
          signOut({ payload: undefined })
          leave()
        }}
      />
      <Row
        title={texts.deleting.title}
        titleColor="danger"
        value={texts.deleting.short}
        onPress={() => setDeleting(true)}
      />
      {deleting && <DeleteAccount logins={logins ?? []} onClose={() => setDeleting(false)} />}
    </SettingsScreen>
  )
}
