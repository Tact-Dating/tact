import { useAtomSet, useAtomValue } from "@effect/atom-react"
import type { MissedAnswer, MissedDate } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { problemOf } from "../account/problems.ts"
import { TactApi } from "../api.ts"
import { AppealForm } from "../safety/AppealForm.tsx"
import { DecisionFacts } from "../safety/DecisionFacts.tsx"
import {
  MissedPause,
  MissedQuestion,
  MissedWarning,
  NoDates,
  StayedSafe,
} from "../safety/MissedNews.tsx"
import { itemsOf, type NewsItem } from "../safety/news.ts"
import { NEWS_KEY, readNewsAtom, safetyNewsAtom, useMarkRead } from "../safety/newsAtoms.ts"
import { Rules } from "../safety/Rules.tsx"
import { askWhoIAmAtom, sessionAtom } from "../session.ts"
import { useShownName, useTexts } from "../texts/useTexts.ts"
import { BottomLink, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"

export default function SafetyNewsRoute() {
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  return useAtomValue(sessionAtom) === null ? null : <News />
}

type Step = "news" | "safe" | "appeal" | "waiting" | "rules"

/** What moderators decided, one screen after the other. */
function News() {
  const texts = useTexts()
  const router = useRouter()
  const result = useAtomValue(safetyNewsAtom)
  const read = useAtomValue(readNewsAtom)
  const markRead = useMarkRead()
  const setRead = useAtomSet(readNewsAtom)
  const sayAnswer = useAtomSet(TactApi.mutation("AnswerMissedDate"), { mode: "promiseExit" })
  const getNews = useAtomSet(TactApi.mutation("GetSafetyNews"), { mode: "promiseExit" })
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const { waiting, problem, ask } = useAsk()
  // The list stays as it was, so nothing changes under someone who is reading.
  const [items, setItems] = useState(() =>
    AsyncResult.isSuccess(result) ? itemsOf(result.value, read) : [],
  )
  const [at, setAt] = useState(0)
  const [step, setStep] = useState<Step>("news")
  const item = items[at]

  const finish = (done: ReadonlyArray<NewsItem>) => {
    const decisions = done.flatMap((each) => ("decision" in each ? [each.decision] : []))
    const answers = done.flatMap((each) => (each.kind === "answer" ? [each.answer.id] : []))
    if (decisions.length + answers.length > 0) void markRead({ decisions, answers })
  }
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"))
  const next = () => {
    if (item) finish([item])
    if (at + 1 >= items.length) return leave()
    setStep("news")
    setAt(at + 1)
  }
  const answer = (date: MissedDate, answer: MissedAnswer) =>
    ask(async () => {
      const exit = await sayAnswer({ payload: { id: date.id, answer } })
      if (exit._tag !== "Success") return problemOf(exit, texts)
      setRead((all) => new Set([...all, date.id]))
      if (answer === "notSafe") {
        setStep("safe")
        return null
      }
      // The first time a warning follows at once, and they read it here.
      const now = await getNews({ payload: undefined, reactivityKeys: [NEWS_KEY] })
      const more = now._tag === "Success" ? itemsOf(now.value, read) : []
      const added = more.filter(({ id }) => items.every((each) => each.id !== id))
      setItems([...items, ...added])
      if (at + 1 >= items.length + added.length) leave()
      else setAt(at + 1)
      return null
    })
  if (item === undefined) return <Nothing onClose={leave} />

  const order = items.flatMap(({ id }) => [
    `${id} news`,
    `${id} safe`,
    `${id} appeal`,
    `${id} waiting`,
    `${id} rules`,
  ])
  return (
    <Slides order={order} at={`${item.id} ${step}`}>
      {step === "rules" ? (
        <Rules onClose={() => setStep("news")} />
      ) : step === "waiting" ? (
        <Waiting onClose={next} />
      ) : step === "safe" ? (
        <StayedSafe onNext={next} />
      ) : item.kind === "missed" ? (
        <MissedQuestion
          date={item.date}
          waiting={waiting}
          problem={problem}
          onAnswer={(said) => void answer(item.date, said)}
        />
      ) : step === "appeal" && item.kind !== "answer" ? (
        <AppealForm
          id={item.decision.id}
          {...(item.decision.rule === "missedDate" && { reasons: ["revenge", "other"] })}
          {...(item.decision.rule === "cancelled" && { reasons: ["other"] })}
          onClose={() => setStep("news")}
          onSent={() => {
            // A pause stops until somebody has looked at it again.
            askWhoIAm((times) => times + 1)
            setStep("waiting")
          }}
        />
      ) : (
        <Item
          item={item}
          onNext={next}
          onAppeal={() => setStep("appeal")}
          onRules={() => setStep("rules")}
          onPhotos={() => {
            finish(items.slice(at))
            router.replace({ pathname: "/edit/[part]", params: { part: "photos" } })
          }}
        />
      )}
    </Slides>
  )
}

/** Only for someone who opens the address by hand. */
function Nothing({ onClose }: { onClose: () => void }) {
  return <Screen onBack={onClose}>{null}</Screen>
}

function Waiting({ onClose }: { onClose: () => void }) {
  const texts = useTexts()
  return (
    <Screen surface="night" scene="night" topHeight={320}>
      <Words title={texts.decision.waiting.title} text={texts.decision.waiting.text} />
      <MainButton label={texts.safetyNews.gotIt} onPress={onClose} />
    </Screen>
  )
}

function Item({
  item,
  onNext,
  onAppeal,
  onRules,
  onPhotos,
}: {
  item: Exclude<NewsItem, { kind: "missed" }>
  onNext: () => void
  onAppeal: () => void
  onRules: () => void
  onPhotos: () => void
}) {
  const texts = useTexts()
  const { safetyNews } = texts
  const shown = useShownName()
  if (item.kind === "missedWarning")
    return <MissedWarning decision={item.decision} onNext={onNext} onAppeal={onAppeal} />
  if (item.kind === "missedPause")
    return <MissedPause decision={item.decision} onNext={onNext} onAppeal={onAppeal} />
  if (item.kind === "noDates")
    return <NoDates decision={item.decision} onNext={onNext} onAppeal={onAppeal} />
  if (item.kind === "answer") {
    const { name, acted } = item.answer
    return (
      <Screen scene="shore" topHeight={320}>
        <View style={{ gap: 14 }}>
          <Words
            title={safetyNews.answer.title}
            text={acted ? safetyNews.answer.acted : safetyNews.answer.nothing}
          />
          {name !== null && <Text color="soft">{safetyNews.answer.about(shown(name))}</Text>}
        </View>
        <MainButton label={safetyNews.gotIt} onPress={onNext} />
      </Screen>
    )
  }
  if (item.kind === "wrong") {
    const { title, text, back, photoBack, action } = safetyNews.wrong
    return (
      <Screen scene="sunrise" topHeight={400}>
        <Words
          title={title}
          text={
            item.decision.measure === "faceCheck" || item.decision.measure === "closed"
              ? `${text} ${back}`
              : item.decision.measure === "photo"
                ? `${text} ${photoBack}`
                : text
          }
        />
        <MainButton label={action} onPress={onNext} />
      </Screen>
    )
  }
  return (
    <Screen surface="night" scene="night" topHeight={260}>
      <View style={{ gap: 24 }}>
        <Words {...safetyNews[item.kind]} />
        <DecisionFacts decision={item.decision} />
      </View>
      <View style={{ gap: 8 }}>
        <MainButton label={safetyNews.gotIt} onPress={onNext} />
        {item.kind === "warning" && (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "center",
              columnGap: 28,
            }}
          >
            {item.decision.appeal === "possible" && (
              <BottomLink label={texts.decision.askAgain} onPress={onAppeal} />
            )}
            <BottomLink label={texts.rules.read} onPress={onRules} />
          </View>
        )}
        {item.kind === "photo" && <BottomLink label={safetyNews.photo.action} onPress={onPhotos} />}
      </View>
    </Screen>
  )
}

const Words = ({ title, text }: { title: string; text: string }) => (
  <View style={{ gap: 14 }}>
    <Text look="title" accessibilityRole="header">
      {title}
    </Text>
    <Text look="lead" color="soft">
      {text}
    </Text>
  </View>
)
