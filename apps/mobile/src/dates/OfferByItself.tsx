import { useAtomSet } from "@effect/atom-react"
import { useState } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton, SecondButton } from "../ui/Button.tsx"
import { Text } from "../ui/Text.tsx"
import { NotHere } from "./Arriving.tsx"
import { byItselfAtom } from "./byItself.ts"
import { askExact } from "./useImHere.ts"

/** Under a date that both agreed on. Nothing looks where the phone is before a yes. */
export function OfferByItself({
  name,
  besideTap = false,
}: {
  name: string
  /** The date is about to begin, so "I'm here" is there too, and matters more. */
  besideTap?: boolean
}) {
  const { dates } = useTexts()
  const answer = useAtomSet(byItselfAtom)
  const [refused, setRefused] = useState(false)
  const accept = async () => {
    const allowed = await askExact().catch(() => false)
    setRefused(!allowed)
    if (allowed) answer("yes")
  }
  return (
    <View style={{ gap: 10, paddingTop: 6, paddingBottom: 10, paddingHorizontal: 8 }}>
      <Text look="step" accessibilityRole="header" style={{ fontSize: 25, lineHeight: 30 }}>
        {dates.offerTap}
      </Text>
      <Text color="soft">{besideTap ? dates.offerNowText(name) : dates.offerTapText(name)}</Text>
      {refused && <NotHere problem="notAllowed" />}
      {besideTap ? (
        <SecondButton label={dates.tapForMe} onPress={() => void accept()} />
      ) : (
        <>
          <MainButton label={dates.tapForMe} onPress={() => void accept()} />
          <BottomLink label={dates.tapMyself} onPress={() => answer("no")} />
        </>
      )}
    </View>
  )
}
