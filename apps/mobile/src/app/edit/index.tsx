import { useAtomValue } from "@effect/atom-react"
import type { Me, MyProfile } from "@tact/api"
import { useRouter } from "expo-router"
import { profileAtom } from "../../api.ts"
import { partDrawings } from "../../profile/drawings.ts"
import { spokenLanguageNames } from "../../profile/spokenLanguages.ts"
import { sessionAtom } from "../../session.ts"
import type { Texts } from "../../texts/languages.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { Drawing } from "../../ui/Drawing.tsx"
import { Row } from "../../ui/Row.tsx"
import { SettingsScreen } from "../../ui/SettingsScreen.tsx"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { useLoaded } from "../../useLoaded.ts"

const PARTS = ["photos", "line", "attracts", "hereFor", "basics", "who"] as const
type Part = (typeof PARTS)[number]

export default function EditProfile() {
  const router = useRouter()
  const texts = useTexts()
  const me = useAtomValue(sessionAtom)?.me
  const loaded = useLoaded(profileAtom)
  const values = loaded.value && valuesOf(loaded.value, me, texts)
  return (
    <SettingsScreen title={texts.you.edit}>
      {values === undefined && <WhileLoading loaded={loaded} />}
      {!loaded.failed &&
        PARTS.map((part) => (
          <Row
            key={part}
            drawing={<Drawing lines={partDrawings[part]} size={36} />}
            title={part === "who" ? texts.who.title : texts.edit[part]}
            loading={values === undefined}
            value={values?.[part] || texts.edit.nothing}
            onPress={() => router.push({ pathname: "/edit/[part]", params: { part } })}
          />
        ))}
    </SettingsScreen>
  )
}

/** What someone has said in each part. Empty when that is nothing. */
const valuesOf = (
  { details, photos }: MyProfile,
  me: Me | undefined,
  texts: Texts,
): Record<Part, string> => {
  const { height, languages, tastes, hereFor, line, sex } = details
  return {
    photos: photos.length === 0 ? "" : texts.edit.photoCount(photos.length),
    line: line.replaceAll("\n", " "),
    attracts: tastes.map((taste) => texts.attracts.tastes[taste]).join(", "),
    hereFor: hereFor === null ? "" : texts.hereFor.options[hereFor],
    basics: [
      ...(height === null ? [] : [texts.basics.centimeters(height)]),
      ...languages.map((language) => spokenLanguageNames[language]),
    ].join(", "),
    who: `${me?.name}, ${texts.who.meOptions[sex]}`,
  }
}
