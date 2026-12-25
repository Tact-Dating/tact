import type { Link } from "@tact/api"
import { useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"

const MOST = 3

/** Says where the links of a message lead, before the message is shown. */
export function LinkSheet({
  links,
  name,
  onShow,
  onWrong,
  onClose,
}: {
  links: ReadonlyArray<Link>
  /** Who wrote it. */
  name: string
  onShow: () => void
  /** They want to block or report the person. */
  onWrong: () => void
  onClose: () => void
}) {
  const texts = useTexts().links
  const more = links.length - MOST
  return (
    <BottomSheet close={texts.close} onClose={onClose}>
      <Text look="step" accessibilityRole="header">
        {texts.title}
      </Text>
      {links.slice(0, MOST).map(({ text, host, rest }, at) => (
        <Paper
          // The same link can be there twice.
          // biome-ignore lint/suspicious/noArrayIndexKey: the links of a message never change
          key={at}
          surface="butter"
          seed={23 + at}
          tilt={at % 2 === 0 ? -1 : 0.8}
          style={{
            alignSelf: "flex-start",
            maxWidth: "100%",
            marginTop: 8,
            marginLeft: -4,
            paddingVertical: 11,
            paddingHorizontal: 20,
          }}
        >
          <Text accessibilityLabel={text} numberOfLines={4}>
            <Text look="strong">{host}</Text>
            {rest}
          </Text>
        </Paper>
      ))}
      {more > 0 && <Text look="label">{`+${more}`}</Text>}
      <Text color="soft" style={{ marginTop: 8, marginBottom: 14 }}>
        {links.some(({ imitates }) => imitates) ? texts.imitates : texts.text}
      </Text>
      <MainButton label={texts.show} onPress={onShow} />
      <BottomLink color="soft" label={texts.wrong(name)} onPress={onWrong} />
    </BottomSheet>
  )
}
