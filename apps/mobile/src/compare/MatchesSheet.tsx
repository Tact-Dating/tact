import { useAtom } from "@effect/atom-react"
import type { PhotoMatches } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useEffect } from "react"
import { problemIn } from "../account/problems.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { dayText } from "../texts/dayText.ts"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { stopAtom } from "./atoms.ts"

/** When the own photos were compared, and the way to stop it. */
export function MatchesSheet({
  matches: { photos, at },
  onCompare,
  onClose,
}: {
  matches: PhotoMatches
  /** Only where the photos are, and while there is one to compare. */
  onCompare?: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { setting } = texts.compare
  const [stopped, stop] = useAtom(stopAtom)
  const { blocked, note } = useNeedsInternet()
  const isOver = AsyncResult.isSuccess(stopped) && !stopped.waiting
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it is stopped
  useEffect(() => {
    if (isOver) onClose()
  }, [isOver])
  return (
    <BottomSheet close={texts.links.close} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {setting.title}
      </Text>
      <Text style={{ marginTop: 8 }}>
        {at === null ? setting.nothing : setting.comparedOn(dayText(at, texts), photos.length)}
      </Text>
      {at !== null && (
        <Text color="soft" style={{ marginBottom: 14 }}>
          {setting.lost}
        </Text>
      )}
      {note ?? <Problem text={problemIn(stopped, texts)} />}
      {onCompare && <MainButton label={setting.start} disabled={blocked} onPress={onCompare} />}
      <SecondButton
        label={setting.stop}
        disabled={blocked}
        waiting={stopped.waiting && texts.loading.saving}
        onPress={() => stop()}
      />
    </BottomSheet>
  )
}
