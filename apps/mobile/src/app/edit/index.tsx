import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { profileAtom } from "../../api.ts"
import { partDrawings } from "../../profile/drawings.ts"
import { NotLoaded } from "../../profile/NotLoaded.tsx"
import { spokenLanguageNames } from "../../profile/spokenLanguages.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { Drawing } from "../../ui/Drawing.tsx"
import { Row } from "../../ui/Row.tsx"
import { SettingsScreen } from "../../ui/SettingsScreen.tsx"

export default function EditProfile() {
  const router = useRouter()
  const texts = useTexts()
  const me = useAtomValue(sessionAtom)?.me
  const result = useAtomValue(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  const back = () => (router.canGoBack() ? router.back() : router.replace("/you"))
  if (!AsyncResult.isSuccess(result)) {
    return <NotLoaded failed={AsyncResult.isFailure(result)} onBack={back} onAgain={refresh} />
  }
  const { badges, details, photos } = result.value
  const { height, languages, tastes, hereFor, line, sex } = details

  const parts = {
    photos: [texts.edit.photos, photos.length > 0 && texts.edit.photoCount(photos.length)],
    line: [texts.edit.line, line.replaceAll("\n", " ")],
    attracts: [texts.edit.attracts, tastes.map((taste) => texts.attracts.tastes[taste]).join(", ")],
    badges: [
      texts.badges.yours,
      badges
        .filter((badge) => !details.hiddenBadges.includes(badge))
        .map((badge) => texts.badges.names[badge])
        .join(", ") || texts.badges.allHidden,
    ],
    hereFor: [texts.edit.hereFor, hereFor && texts.hereFor.options[hereFor]],
    basics: [
      texts.edit.basics,
      [
        ...(height === null ? [] : [texts.basics.centimeters(height)]),
        ...languages.map((language) => spokenLanguageNames[language]),
      ].join(", "),
    ],
    who: [texts.who.title, `${me?.name}, ${texts.who.meOptions[sex]}`],
  } as const
  // Nothing to say about badges before there is one.
  const shown = (Object.keys(parts) as Array<keyof typeof parts>).filter(
    (part) => part !== "badges" || badges.length > 0,
  )
  return (
    <SettingsScreen title={texts.you.edit}>
      {shown.map((part) => (
        <Row
          key={part}
          drawing={<Drawing lines={partDrawings[part]} size={36} />}
          title={parts[part][0]}
          value={parts[part][1] || texts.edit.nothing}
          onPress={() => router.push({ pathname: "/edit/[part]", params: { part } })}
        />
      ))}
    </SettingsScreen>
  )
}
