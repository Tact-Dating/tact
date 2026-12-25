import { useAtomSet } from "@effect/atom-react"
import { PACKS, Pack } from "@tact/api"
import * as Crypto from "expo-crypto"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { DIAMONDS_KEY, diamondsAtom, TactApi } from "../api.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { MainButton } from "../ui/Button.tsx"
import { DiamondRow } from "../ui/icons.tsx"
import { TextBar } from "../ui/Loading.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { useShapes } from "../ui/shapes.ts"
import { On } from "../ui/surface.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors, surfaces } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import { useAsk } from "../useAsk.ts"
import { useLoaded } from "../useLoaded.ts"

/** Only for testing. The real ones come from the store, in the person's own currency. */
const TEST_PRICES: Record<Pack, string> = {
  diamonds5: "19.99 zł",
  diamonds15: "49.99 zł",
  diamonds40: "99.99 zł",
}

/** Where people buy diamonds. Someone who has them goes back to where they came from. */
export default function Shop() {
  const texts = useTexts()
  const router = useRouter()
  const loaded = useLoaded(diamondsAtom, { fresh: true })
  const diamonds = loaded.value
  const waits = useShapes(diamonds === undefined && !loaded.failed)
  const buy = useAtomSet(TactApi.mutation("BuyDiamonds"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  // A purchase keeps its id until it went through, so that trying again can't count twice.
  const [{ pack, id }, setPicked] = useState(() => pick("diamonds15"))
  const isOpen = diamonds?.shop === "standIn"

  const onBuy = async () => {
    const exit = await buy({
      payload: { purchase: { _tag: "StandIn", id, pack } },
      reactivityKeys: [DIAMONDS_KEY],
    })
    if (exit._tag === "Failure") return texts.problems.unreachable
    if (router.canGoBack()) router.back()
    else router.replace("/you")
    return null
  }

  return (
    <SettingsScreen
      surface="pine"
      title={texts.diamonds.shopTitle}
      footer={
        <View style={{ gap: 14, marginTop: 24 }}>
          {needs ?? <Problem text={problem} />}
          {diamonds === undefined ? (
            needs === null && <WhileLoading loaded={loaded} />
          ) : (
            <Text look="small" color="soft" style={{ textAlign: "center" }}>
              {isOpen ? texts.diamonds.testPrices : texts.diamonds.closed}
            </Text>
          )}
          <MainButton
            label={texts.diamonds.buy}
            disabled={!isOpen || blocked}
            waiting={waiting && texts.loading.moment}
            onPress={() => void ask(onBuy)}
          />
        </View>
      }
    >
      <Text look="lead" color="soft" style={{ marginBottom: 24 }}>
        {texts.diamonds.shopText}
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
        {Pack.literals.map((each, at) => {
          const picked = each === pack
          const price = isOpen ? TEST_PRICES[each] : null
          return (
            <Pressable
              key={each}
              accessibilityRole="radio"
              accessibilityLabel={[texts.diamonds.pack(PACKS[each]), price]
                .filter((part) => part !== null)
                .join(", ")}
              accessibilityState={{ checked: picked }}
              aria-checked={picked}
              disabled={waiting}
              onPress={() => !picked && setPicked(pick(each))}
              style={{
                minHeight: 84,
                paddingHorizontal: 20,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                borderRadius: 18,
                backgroundColor: picked ? colors.butter : surfaces.pine.tile,
              }}
            >
              <On surface={picked ? "butter" : "pine"}>
                <DiamondRow count={at + 1} />
                <Text look="step" style={{ flex: 1 }}>
                  {String(PACKS[each])}
                </Text>
                {waits ? <TextBar width={72} /> : <Text look="strong">{price}</Text>}
              </On>
            </Pressable>
          )
        })}
      </View>
    </SettingsScreen>
  )
}

const pick = (pack: Pack) => ({ pack, id: Crypto.randomUUID() })
