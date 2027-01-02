import { useMemo, useState } from "react"
import { Linking, Share, View } from "react-native"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { LinkButton, SecondButton } from "../ui/Button.tsx"
import { Linked } from "../ui/Linked.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { useSurface } from "../ui/surface.tsx"
import { Text } from "../ui/Text.tsx"
import { useBack } from "../useBack.ts"
import { privacy } from "./privacy.ts"
import { type Block, blocksOf, plainText } from "./read.ts"
import { terms } from "./terms.ts"

const legal = { terms, privacy }
export type LegalText = keyof typeof legal

export const isLegalText = (link: string): link is LegalText => link in legal

/** The terms or the privacy policy. They exist in Polish and English, whatever the app speaks. */
export function Legal({
  which,
  onOther,
  onBack,
}: {
  which: LegalText
  /** One text names the other. */
  onOther: (which: LegalText) => void
  /** Where there is no way back that the router knows. */
  onBack?: () => void
}) {
  const texts = useTexts()
  const language = useLanguage()
  const [shown, setShown] = useState<"pl" | "en">(language === "pl" ? "pl" : "en")
  const blocks = useMemo(() => blocksOf(legal[which][shown]), [which, shown])
  const [first, ...rest] = blocks
  const title = first?.kind === "title" ? first.text : ""
  const open = (link: string) => {
    if (isLegalText(link)) onOther(link)
    else Linking.openURL(link).catch(() => undefined)
  }
  return (
    <SettingsScreen
      title={title}
      {...(onBack && { onBack })}
      footer={
        <SecondButton
          label={texts.legal.save}
          style={{ marginTop: 32 }}
          // Closing the sheet of the phone again is no mistake.
          onPress={() => void Share.share({ title, message: plainText(blocks) }).catch(() => null)}
        />
      }
    >
      {language !== "pl" && language !== "en" && (
        <Text color="soft">{texts.legal.onlyPolishAndEnglish}</Text>
      )}
      <LinkButton
        label={shown === "pl" ? "Read in English" : "Czytaj po polsku"}
        onPress={() => setShown(shown === "pl" ? "en" : "pl")}
        style={{ alignSelf: "flex-start", marginLeft: -8 }}
      />
      {rest.map((block, at) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the blocks never change their places
        <ShownBlock key={at} block={block} onLink={open} />
      ))}
    </SettingsScreen>
  )
}

function ShownBlock({ block, onLink }: { block: Block; onLink: (link: string) => void }) {
  const { line } = useSurface()
  if (block.kind === "title" || block.kind === "heading") {
    return (
      <Text look="heading" accessibilityRole="header" style={{ marginTop: 28 }}>
        {block.text}
      </Text>
    )
  }
  if (block.kind === "point") {
    return (
      <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }}>
        <Text>•</Text>
        <Linked text={block.pieces} onLink={onLink} style={{ flex: 1 }} />
      </View>
    )
  }
  if (block.kind === "quote") {
    return (
      <View style={{ borderLeftWidth: 3, borderColor: line, paddingLeft: 14, paddingTop: 12 }}>
        <Linked text={block.pieces} onLink={onLink} />
      </View>
    )
  }
  if (block.kind === "line") {
    return <Linked text={block.pieces} onLink={onLink} style={{ marginTop: 12 }} />
  }
  return (
    <View style={{ borderTopWidth: 1, borderColor: line, marginTop: 16, paddingTop: 14, gap: 8 }}>
      <Linked text={block.first} onLink={onLink} />
      {block.cells.map(({ name, pieces }) => (
        <View key={name}>
          <Text look="small" color="soft">
            {name}
          </Text>
          <Linked text={pieces} onLink={onLink} />
        </View>
      ))}
    </View>
  )
}

/** Both texts where the router has no say, like before signing in. */
export function ReadLegal({ first, onClose }: { first: LegalText; onClose: () => void }) {
  const [which, setWhich] = useState(first)
  const back = () => (which === first ? onClose() : setWhich(first))
  useBack(back)
  return <Legal key={which} which={which} onOther={setWhich} onBack={back} />
}
