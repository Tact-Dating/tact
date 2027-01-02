import { useAtom, useAtomValue } from "@effect/atom-react"
import type { MyProfile, PhotoId } from "@tact/api"
import { useRouter } from "expo-router"
import { useState } from "react"
import { useTexts } from "../texts/useTexts.ts"
import { FaceMatches } from "../ui/icons.tsx"
import { PaperRow } from "../ui/PaperRow.tsx"
import { colors } from "../ui/theme.ts"
import { canCompareAtom, offerAtom, unmatchedAtom } from "./atoms.ts"
import { MatchesSheet } from "./MatchesSheet.tsx"
import { Note } from "./Note.tsx"

/** Under the own photos: what the phone found out about them, or the offer to compare them. */
export function Comparing({
  profile: { matches },
  getting,
  onAnother,
}: {
  profile: MyProfile
  /** The phone is still handing over the other photo. */
  getting: boolean
  onAnother: (id: PhotoId) => void
}) {
  const texts = useTexts()
  const { offer, result, mark, setting } = texts.compare
  const router = useRouter()
  const canCompare = useAtomValue(canCompareAtom)
  const [unmatched, keep] = useAtom(unmatchedAtom)
  const [offered, answer] = useAtom(offerAtom)
  const [opened, setOpened] = useState(false)
  if (matches === null) return null
  const compare = () => router.push("/compare-photos")

  const about = unmatched[0]
  if (about !== undefined) {
    return (
      <Note
        title={(about.face === null ? result.noFace : result.noMatch)(about.photo)}
        text={result.tip}
        first={{ label: result.keep, onPress: () => keep(about.id) }}
        second={{
          label: getting ? texts.photos.getting : result.another,
          onPress: () => onAnother(about.id),
        }}
      />
    )
  }
  if (offered !== null) {
    const { title, text, more } = offer[offered]
    return (
      <Note
        title={title}
        text={text}
        first={{ label: offer.later, onPress: () => answer("later") }}
        second={{ label: more, onPress: compare }}
      />
    )
  }
  const count = matches.photos.length
  if (count === 0) {
    return canCompare ? (
      <PaperRow
        drawing={<FaceMatches color={colors.pine} size={28} />}
        title={setting.start}
        text={matches.agreed ? result.nothing : setting.none}
        onPress={compare}
      />
    ) : null
  }
  return (
    <>
      <PaperRow
        drawing={<FaceMatches color={colors.pine} size={28} />}
        title={mark.title(count)}
        text={result.seen}
        onPress={() => setOpened(true)}
      />
      {opened && (
        <MatchesSheet
          matches={matches}
          onClose={() => setOpened(false)}
          {...(canCompare && {
            onCompare: () => {
              setOpened(false)
              compare()
            },
          })}
        />
      )}
    </>
  )
}
