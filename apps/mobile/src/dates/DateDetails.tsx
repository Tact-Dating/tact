import { useAtom } from "@effect/atom-react"
import { type ChatDate, isAhead } from "@tact/api"
import { useEffect, useState } from "react"
import { Linking, View } from "react-native"
import { mapsLink } from "../places/mapsLink.ts"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { surfaces } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { byItselfAtom } from "./byItself.ts"
import { agreedWhen } from "./days.ts"

/** What both agreed on. The way to cancel is here, and nowhere in the chat itself. */
export function DateDetails({
  date,
  name,
  kept,
  startsWithCancel,
  onCancel,
  onClose,
}: {
  date: ChatDate
  name: string
  /** The chat has no end. */
  kept: boolean
  /** They already said that they can't make it. */
  startsWithCancel: boolean
  onCancel: (another: boolean) => void
  onClose: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  const [byItself, setByItself] = useAtom(byItselfAtom)
  const [cancelling, setCancelling] = useState(startsWithCancel)
  // The other person cancelled it meanwhile, which stands in the chat.
  const isOver = date.state !== "agreed"
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when it is over
  useEffect(() => {
    if (isOver) onClose()
  }, [isOver])

  if (cancelling) {
    return (
      <BottomSheet close={texts.dates.keepIt} onClose={onClose}>
        <Text look="step" accessibilityRole="header">
          {texts.dates.cancelTitle}
        </Text>
        <Text color="soft" style={{ marginBottom: 14 }}>
          {texts.dates.cancelText(name)}
        </Text>
        <MainButton label={texts.dates.cancelAndAsk} onPress={() => onCancel(true)} />
        <SecondButton label={texts.dates.onlyCancel} onPress={() => onCancel(false)} />
        <BottomLink label={texts.dates.keepIt} onPress={onClose} />
      </BottomSheet>
    )
  }

  const { line } = surfaces.paper
  const lines = [
    [texts.dates.when, agreedWhen(date.startsAt, now, texts)],
    ...(date.idea === null ? [] : [[texts.dates.idea, texts.dates.ideas[date.idea]]]),
    ...(date.place === "" ? [] : [[texts.dates.where, date.place]]),
    [texts.dates.thisChat, kept ? texts.chat.noLimit : texts.dates.openUntil],
  ]
  return (
    <BottomSheet close={texts.dates.back} onClose={onClose}>
      <Text look="step" accessibilityRole="header" style={{ marginBottom: 6 }}>
        {texts.dates.detailsTitle(name)}
      </Text>
      {lines.map(([label, value]) => (
        <View
          key={label}
          accessible
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 20,
            paddingVertical: 12,
            borderBottomWidth: 1,
            borderColor: line,
          }}
        >
          <Text color="soft">{label}</Text>
          <Text look="label" style={{ flexShrink: 1, textAlign: "right" }}>
            {value}
          </Text>
        </View>
      ))}
      {date.spot !== null && (
        <LinkButton
          label={texts.dates.openMaps}
          onPress={() => date.spot && void Linking.openURL(mapsLink(date.place, date.spot))}
          style={{ alignSelf: "flex-end", paddingHorizontal: 0 }}
        />
      )}
      <Text look="small" color="soft" style={{ marginTop: 6, marginBottom: 12 }}>
        {texts.dates.tellFriend}
      </Text>
      {date.spot !== null && byItself === "no" && isAhead(date, now) && (
        <BottomLink
          color="soft"
          label={texts.dates.offerAgain}
          onPress={() => {
            // The chat offers it again, and says what it means.
            setByItself(null)
            onClose()
          }}
        />
      )}
      {isAhead(date, now) && (
        <BottomLink color="soft" label={texts.dates.cancel} onPress={() => setCancelling(true)} />
      )}
    </BottomSheet>
  )
}
