import { useAtomSet, useAtomValue } from "@effect/atom-react"
import { accountToken, PACKS, Pack } from "@tact/api"
import * as Crypto from "expo-crypto"
import { Redirect, useRouter } from "expo-router"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { DIAMONDS_KEY, diamondsAtom, TactApi } from "../api.ts"
import { notice } from "../errors/notice.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { sessionAtom } from "../session.ts"
import { appStore } from "../shop/appStore.ts"
import { isOpen } from "../shop/isOpen.ts"
import { pricesAtom, useSettle } from "../shop/useDiamonds.ts"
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

/**
 * Where people buy diamonds. Someone who has them goes back to where they came from. Nothing leads
 * here while there are none to buy.
 */
export default function Shop() {
  const texts = useTexts()
  const router = useRouter()
  const me = useAtomValue(sessionAtom)?.me
  const diamonds = useLoaded(diamondsAtom, { fresh: true })
  const shop = diamonds.value?.shop
  const loaded = useLoaded(pricesAtom, { fresh: true })
  const prices = loaded.value
  const waits = useShapes(prices === undefined && !loaded.failed)
  const buy = useAtomSet(TactApi.mutation("BuyDiamonds"), { mode: "promiseExit" })
  const settle = useSettle()
  const { waiting, problem, ask, forget } = useAsk()
  const { blocked, note: needs } = useNeedsInternet()
  // A purchase keeps its id until it went through, so that trying again can't count twice.
  const [{ pack, id }, setPicked] = useState(() => pick("diamonds7"))
  /** It is paid or about to be, so buying again would cost money twice. */
  const [later, setLater] = useState<"pending" | "onTheWay" | null>(null)
  if (me === undefined || (shop !== undefined && !isOpen(shop, appStore !== null))) {
    return <Redirect href="/you" />
  }

  const buyFromTests = async () => {
    const exit = await buy({
      payload: { purchase: { _tag: "StandIn", id, pack } },
      reactivityKeys: [DIAMONDS_KEY],
    })
    return exit._tag === "Failure" ? { problem: texts.problems.unreachable } : "bought"
  }

  const buyFromApple = async (store: NonNullable<typeof appStore>) => {
    const outcome = await store.buy(pack, accountToken(me.id)).catch((error: unknown) => {
      notice("Buying diamonds failed", error)
      return null
    })
    if (outcome === null) return { problem: texts.diamonds.notBought }
    if (outcome.state === "cancelled") return { problem: null }
    if (outcome.state === "pending") {
      setLater("pending")
      return { problem: null }
    }
    const settled = await settle(outcome.purchase)
    if (settled === "void") return { problem: texts.diamonds.notBought }
    if (settled === "given") return "bought"
    setLater("onTheWay")
    return { problem: null }
  }

  const onBuy = async () => {
    const outcome =
      shop === "appStore" && appStore !== null ? await buyFromApple(appStore) : await buyFromTests()
    if (outcome !== "bought") return outcome.problem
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
          {prices === undefined && needs === null && (
            <WhileLoading
              loaded={{
                failed: loaded.failed,
                again: diamonds.value === undefined ? diamonds.again : loaded.again,
              }}
            />
          )}
          {(shop === "standIn" || later !== null) && (
            <Text
              look="small"
              color="soft"
              accessibilityLiveRegion="polite"
              style={{ textAlign: "center" }}
            >
              {later === null ? texts.diamonds.testPrices : texts.diamonds[later]}
            </Text>
          )}
          <MainButton
            label={texts.diamonds.buy}
            disabled={prices?.[pack] === undefined || blocked || later !== null}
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
          const price = prices?.[each]
          // The store doesn't sell this one here.
          if (prices !== undefined && price === undefined) return null
          return (
            <Pressable
              key={each}
              accessibilityRole="radio"
              accessibilityLabel={[texts.diamonds.pack(PACKS[each]), price]
                .filter((part) => part !== undefined)
                .join(", ")}
              accessibilityState={{ checked: picked }}
              aria-checked={picked}
              disabled={waiting || later !== null}
              onPress={() => {
                if (picked) return
                forget()
                setPicked(pick(each))
              }}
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
