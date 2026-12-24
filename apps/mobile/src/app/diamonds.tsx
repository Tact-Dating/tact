import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { PACKS, Pack } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import * as Crypto from "expo-crypto"
import { useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { DIAMONDS_KEY, diamondsAtom, TactApi } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { DiamondPile } from "../ui/icons.tsx"
import { SettingsScreen } from "../ui/SettingsScreen.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"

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
  const result = useAtomValue(diamondsAtom)
  const refresh = useAtomRefresh(diamondsAtom)
  const buy = useAtomSet(TactApi.mutation("BuyDiamonds"), { mode: "promiseExit" })
  const { waiting, problem, ask } = useAsk()
  // A purchase keeps its id until it went through, so that trying again can't count twice.
  const [{ pack, id }, setPicked] = useState(() => pick("diamonds15"))
  const isOpen = AsyncResult.isSuccess(result) && result.value.shop === "standIn"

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
      title={texts.diamonds.shopTitle}
      footer={
        <View style={{ gap: 14, marginTop: 24 }}>
          <Problem text={problem} />
          {AsyncResult.isFailure(result) ? (
            <View style={{ alignItems: "center" }}>
              <Text color={colors.quiet}>{texts.common.unreachable}</Text>
              <LinkButton label={texts.common.tryAgain} onPress={refresh} />
            </View>
          ) : (
            AsyncResult.isSuccess(result) && (
              <Text look="small" color={colors.quiet} style={{ textAlign: "center" }}>
                {isOpen ? texts.diamonds.testPrices : texts.diamonds.closed}
              </Text>
            )
          )}
          <MainButton
            label={texts.diamonds.buy}
            disabled={waiting || !isOpen}
            onPress={() => void ask(onBuy)}
          />
        </View>
      }
    >
      <Text color={colors.soft} style={{ marginBottom: 24 }}>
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
                minHeight: 96,
                paddingHorizontal: 22,
                flexDirection: "row",
                alignItems: "center",
                borderWidth: 1,
                borderColor: picked ? colors.burgundyLine : colors.choiceLine,
                borderRadius: 22,
                backgroundColor: picked ? colors.burgundy : colors.field,
              }}
            >
              <DiamondPile count={at + 1} />
              <Text look="title" style={{ flex: 1 }}>
                {PACKS[each]}
              </Text>
              <Text look="strong" style={{ fontSize: 17 }}>
                {price}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </SettingsScreen>
  )
}

const pick = (pack: Pack) => ({ pack, id: Crypto.randomUUID() })
