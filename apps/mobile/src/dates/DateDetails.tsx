import { useAtom } from "@effect/atom-react"
import { type ChatDate, isAhead, type UserId } from "@tact/api"
import { useState } from "react"
import { View } from "react-native"
import { PlaceLink } from "../places/PlaceLink.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SecondButton, SmallButton } from "../ui/Button.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { surfaces } from "../ui/theme.ts"
import { useNow } from "../useNow.ts"
import { byItselfAtom } from "./byItself.ts"
import { agreedWhen } from "./days.ts"

/**
 * What both agreed on, or what one of them asked. The way to cancel is here, and nowhere in
 * the chat itself.
 */
export function DateDetails({
  date,
  name,
  kept,
  startsWithCancel,
  me,
  onAnswer,
  onChange,
  onTakeBack,
  onCancel,
  onMap,
  onClose,
}: {
  date: ChatDate
  name: string
  /** The chat has no end. */
  kept: boolean
  /** They already said that they can't make it. */
  startsWithCancel: boolean
  me: UserId | null
  /** For a question that waits. */
  onAnswer: (yes: boolean) => void
  onChange: () => void
  onTakeBack: () => void
  onCancel: (another: boolean) => void
  /** Shows the place on a map. */
  onMap: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const now = useNow()
  const [byItself, setByItself] = useAtom(byItselfAtom)
  const [cancelling, setCancelling] = useState(startsWithCancel)
  const { state } = date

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

  const mine = date.askedBy === me
  const { line } = surfaces.paper
  const lines = [
    [texts.dates.when, agreedWhen(date.startsAt, now, texts)],
    ...(date.idea === null ? [] : [[texts.dates.idea, texts.dates.ideas[date.idea]]]),
    ...(date.place === "" ? [] : [[texts.dates.where, date.place]]),
    ...(state === "agreed"
      ? [[texts.dates.thisChat, kept ? texts.chat.noLimit : texts.dates.openUntil]]
      : mine
        ? [[texts.dates.answer, texts.dates.notYet]]
        : []),
  ]
  return (
    <BottomSheet close={texts.dates.back} onClose={onClose}>
      <Text look="step" accessibilityRole="header" style={{ marginBottom: 6 }}>
        {state === "agreed"
          ? texts.dates.detailsTitle(name)
          : mine
            ? texts.dates.youAsk(name)
            : texts.dates.theyAsk(name)}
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
      {state === "agreed" && (
        <Text look="small" color="soft" style={{ marginTop: 6 }}>
          {texts.dates.tellFriend}
        </Text>
      )}
      {state === "asked" && !mine ? (
        <>
          <PlaceLink date={date} onMap={onMap} style={{ alignSelf: "flex-start" }} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 }}>
            <SmallButton
              main={false}
              label={texts.dates.no}
              onPress={() => onAnswer(false)}
              style={{ flexGrow: 1 }}
            />
            <SmallButton
              label={texts.dates.yes}
              onPress={() => onAnswer(true)}
              style={{ flexGrow: 1 }}
            />
          </View>
        </>
      ) : (
        <View style={{ marginTop: 12 }}>
          <PlaceLink main date={date} onMap={onMap} />
        </View>
      )}
      {state === "asked" && mine && (
        <>
          <SecondButton label={texts.dates.change} onPress={onChange} />
          <BottomLink color="soft" label={texts.dates.takeBack} onPress={onTakeBack} />
        </>
      )}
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
