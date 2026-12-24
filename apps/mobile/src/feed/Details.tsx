import type { FeedPerson, Taste } from "@tact/api"
import type { ReactNode } from "react"
import { View } from "react-native"
import { badgeDrawings } from "../badges/drawings.ts"
import {
  drinkingDrawings,
  hereForDrawings,
  signDrawings,
  tasteDrawings,
} from "../profile/drawings.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Drawing, type Lines } from "../ui/Drawing.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, lookColors } from "../ui/theme.ts"

/** Not quite in a row, as if put there by hand. */
const DROPS = [0, 14, 5]

/** The last page of a person: everything they told about themselves. */
export function Details({
  person,
  ownTastes,
  top,
  height,
}: {
  person: FeedPerson
  ownTastes: ReadonlyArray<Taste>
  /** The room that the buttons at the top take. */
  top: number
  height: number
}) {
  const texts = useTexts()
  const { badges, details, sign } = person
  const { drinking, hereFor, tastes, languages } = details
  const answers: ReadonlyArray<readonly [Lines, string]> = [
    ...(drinking === null
      ? []
      : [[drinkingDrawings[drinking], texts.feed.drinking[drinking]] as const]),
    ...(hereFor === null
      ? []
      : [[hereForDrawings[hereFor], texts.hereFor.options[hereFor]] as const]),
    ...(sign === null ? [] : [[signDrawings[sign], texts.basics.signs[sign]] as const]),
  ]
  const rows = [answers, badges, tastes].reduce((sum, each) => sum + Math.ceil(each.length / 3), 0)
  // All of it has to fit, because a finger that moves up goes on to the next person.
  // The diamond and the heart stand where the last row would end.
  const buttons = tastes.length % 3 === 1 ? 20 : 72
  const room = (height - top - 96 - 60 - buttons) / Math.max(1, rows)
  const wordLines = rows > 4 ? 1 : 2
  const box = Math.max(26, Math.min(80, room - 14 - 17 * wordLines))
  return (
    <View
      style={{
        flex: 1,
        paddingTop: top,
        paddingHorizontal: 18,
        backgroundColor: lookColors[details.look],
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          justifyContent: "space-between",
          paddingHorizontal: 6,
          marginBottom: 12,
        }}
      >
        <Text
          look="huge"
          style={{ fontSize: 96, lineHeight: 96, letterSpacing: -3.8, includeFontPadding: false }}
        >
          {person.age}
        </Text>
        <Text look="step" style={{ flexShrink: 1, textAlign: "right", paddingBottom: 6 }}>
          {[
            ...(details.height === null ? [] : [texts.basics.centimeters(details.height)]),
            languages.map((language) => language.toUpperCase()).join(" "),
          ].join("\n")}
        </Text>
      </View>
      <Three>
        {answers.map(([lines, words], at) => (
          <Item key={words} words={words} at={at} box={box} wordLines={wordLines}>
            <Drawing lines={lines} size={box * 0.75} />
          </Item>
        ))}
      </Three>
      {badges.length > 0 && (
        <Three>
          {badges.map((badge, at) => (
            <Item
              key={badge}
              words={texts.badges.names[badge]}
              at={at}
              box={box}
              wordLines={wordLines}
            >
              <Ring size={box}>
                <Drawing lines={badgeDrawings[badge]} size={box * 0.52} />
              </Ring>
            </Item>
          ))}
        </Three>
      )}
      {tastes.length > 0 && (
        <>
          <Text
            look="step"
            accessibilityRole="header"
            style={{ fontSize: 27, lineHeight: 32, marginTop: 10, marginBottom: 8, marginLeft: 6 }}
          >
            {texts.feed.attracts}
          </Text>
          <Three>
            {tastes.map((taste, at) => {
              const shared = ownTastes.includes(taste)
              return (
                <Item
                  key={taste}
                  words={texts.attracts.tastes[taste]}
                  at={at}
                  box={box}
                  wordLines={wordLines}
                >
                  {shared ? (
                    <Blob at={at} size={box}>
                      <Drawing
                        lines={tasteDrawings[taste]}
                        size={box * 0.65}
                        main={colors.onShared}
                        gold={colors.onSharedGold}
                      />
                    </Blob>
                  ) : (
                    <Drawing lines={tasteDrawings[taste]} size={box * 0.75} />
                  )}
                </Item>
              )
            })}
          </Three>
        </>
      )}
    </View>
  )
}

const Three = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{children}</View>
)

function Item({
  words,
  at,
  box,
  wordLines,
  children,
}: {
  words: string
  at: number
  box: number
  wordLines: number
  children: ReactNode
}) {
  return (
    <View
      style={{
        width: "33.3%",
        alignItems: "center",
        paddingHorizontal: 1,
        paddingBottom: 8,
        marginTop: box < 80 ? 0 : DROPS[at % 3],
      }}
    >
      <View style={{ height: box, alignItems: "center", justifyContent: "center" }}>
        {children}
      </View>
      <Text
        look="label"
        numberOfLines={wordLines}
        adjustsFontSizeToFit
        style={{ marginTop: 5, fontSize: 14, lineHeight: 17, textAlign: "center" }}
      >
        {words}
      </Text>
    </View>
  )
}

/** Around what others said about them. */
const Ring = ({ size, children }: { size: number; children: ReactNode }) => (
  <View
    style={{
      width: size * 0.95,
      height: size * 0.95,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: colors.gold,
      borderRadius: size / 2,
    }}
  >
    {children}
  </View>
)

/** Behind what both like. Every one is a little different. */
function Blob({ at, size, children }: { at: number; size: number; children: ReactNode }) {
  const [a, b] = at % 2 === 0 ? [0.56, 0.44] : [0.44, 0.56]
  return (
    <View
      style={{
        width: size * 1.05,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        borderTopLeftRadius: size * a,
        borderTopRightRadius: size * b,
        borderBottomRightRadius: size * a,
        borderBottomLeftRadius: size * b,
        backgroundColor: colors.shared,
      }}
    >
      {children}
    </View>
  )
}
