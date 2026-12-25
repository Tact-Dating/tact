import { useAtomValue } from "@effect/atom-react"
import type { MyProfile } from "@tact/api"
import { useRouter } from "expo-router"
import { View } from "react-native"
import { profileAtom } from "../../api.ts"
import { spokenLanguageNames } from "../../profile/spokenLanguages.ts"
import { sessionAtom } from "../../session.ts"
import type { Texts } from "../../texts/languages.ts"
import { useShownName, useTexts } from "../../texts/useTexts.ts"
import { Paper } from "../../ui/Paper.tsx"
import { PersonPhoto } from "../../ui/Person.tsx"
import { Row } from "../../ui/Row.tsx"
import { SettingsScreen } from "../../ui/SettingsScreen.tsx"
import { Sticker, type StickerName } from "../../ui/Sticker.tsx"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { useLoaded } from "../../useLoaded.ts"

const PARTS = ["photos", "line", "attracts", "badges", "hereFor", "basics", "who"] as const
type Part = (typeof PARTS)[number]

export default function EditProfile() {
  const router = useRouter()
  const texts = useTexts()
  const shown = useShownName()
  const me = useAtomValue(sessionAtom)?.me
  const loaded = useLoaded(profileAtom)
  const values = loaded.value && valuesOf(loaded.value, shown(me?.name ?? ""), texts)
  return (
    <SettingsScreen title={texts.you.edit}>
      {values === undefined && <WhileLoading loaded={loaded} />}
      {!loaded.failed &&
        // Nothing to say about badges before there is one.
        PARTS.filter((part) => part !== "badges" || loaded.value?.badges.length).map((part) => (
          <Row
            key={part}
            drawing={<PartPicture part={part} profile={loaded.value} />}
            title={titleOf(part, texts)}
            loading={values === undefined}
            value={values?.[part] || texts.edit.nothing}
            onPress={() => router.push({ pathname: "/edit/[part]", params: { part } })}
          />
        ))}
    </SettingsScreen>
  )
}

/** What the row is about, in a picture. The words are next to it. */
function PartPicture({ part, profile }: { part: Part; profile: MyProfile | undefined }) {
  if (part === "photos") {
    return (
      <PersonPhoto
        width={60}
        height={60}
        border={5}
        photo={profile?.photos[0]}
        loading={profile === undefined}
      />
    )
  }
  return (
    <View style={{ width: 60, alignItems: "center" }}>
      {part === "line" ? (
        <Paper surface="butter" seed={8} style={{ width: 44, height: 36 }} />
      ) : (
        <Sticker name={STICKERS[part]} height={48} />
      )}
    </View>
  )
}

const STICKERS: Record<Exclude<Part, "photos" | "line">, StickerName> = {
  attracts: "humor",
  badges: "badge-kind",
  hereFor: "toothbrushes",
  basics: "height",
  who: "curiosity",
}

const titleOf = (part: Part, texts: Texts) => {
  if (part === "who") return texts.who.title
  return part === "badges" ? texts.badges.yours : texts.edit[part]
}

const photosText = (photos: number, hasVideo: boolean, { edit }: Texts) => {
  if (photos === 0) return hasVideo ? edit.onlyVideo : ""
  const count = edit.photoCount(photos)
  return hasVideo ? edit.andVideo(count) : count
}

/** What someone has said in each part. Empty when that is nothing. */
const valuesOf = (
  { badges, details, photos, video }: MyProfile,
  name: string,
  texts: Texts,
): Record<Part, string> => {
  const { height, languages, tastes, hereFor, line, sex } = details
  return {
    photos: photosText(photos.length, video !== null, texts),
    line: line.replaceAll("\n", " "),
    attracts: tastes.map((taste) => texts.attracts.tastes[taste]).join(", "),
    badges:
      badges
        .filter((badge) => !details.hiddenBadges.includes(badge))
        .map((badge) => texts.badges.names[badge])
        .join(", ") || texts.badges.allHidden,
    hereFor: hereFor === null ? "" : texts.hereFor.options[hereFor],
    basics: [
      ...(height === null ? [] : [texts.basics.centimeters(height)]),
      ...languages.map((language) => spokenLanguageNames[language]),
    ].join(", "),
    who: `${name}, ${texts.who.meOptions[sex]}`,
  }
}
