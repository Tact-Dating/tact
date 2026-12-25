import { useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { AppealForm } from "../safety/AppealForm.tsx"
import { DecisionFacts } from "../safety/DecisionFacts.tsx"
import { itemsOf, type NewsItem } from "../safety/news.ts"
import { readNewsAtom, safetyNewsAtom, useMarkRead } from "../safety/newsAtoms.ts"
import { Rules } from "../safety/Rules.tsx"
import { sessionAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton } from "../ui/Button.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Text } from "../ui/Text.tsx"

export default function SafetyNewsRoute() {
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  return useAtomValue(sessionAtom) === null ? null : <News />
}

type Step = "news" | "appeal" | "waiting" | "rules"

/** What moderators decided, one screen after the other. */
function News() {
  const router = useRouter()
  const result = useAtomValue(safetyNewsAtom)
  const read = useAtomValue(readNewsAtom)
  const markRead = useMarkRead()
  // The list stays as it was, so nothing changes under someone who is reading.
  const [items] = useState(() => (AsyncResult.isSuccess(result) ? itemsOf(result.value, read) : []))
  const [at, setAt] = useState(0)
  const [step, setStep] = useState<Step>("news")
  const item = items[at]

  const finish = (done: ReadonlyArray<NewsItem>) =>
    markRead({
      decisions: done.flatMap((each) => (each.kind === "answer" ? [] : [each.decision.id])),
      answers: done.flatMap((each) => (each.kind === "answer" ? [each.answer.id] : [])),
    })
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/"))
  const next = () => {
    if (item) finish([item])
    if (at + 1 >= items.length) return leave()
    setStep("news")
    setAt(at + 1)
  }
  if (item === undefined) return <Nothing onClose={leave} />

  const order = items.flatMap(({ id }) => [
    `${id} news`,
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
      ) : step === "appeal" && item.kind !== "answer" ? (
        <AppealForm
          id={item.decision.id}
          onClose={() => setStep("news")}
          onSent={() => setStep("waiting")}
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
  item: NewsItem
  onNext: () => void
  onAppeal: () => void
  onRules: () => void
  onPhotos: () => void
}) {
  const texts = useTexts()
  const { safetyNews } = texts
  if (item.kind === "answer") {
    const { name, acted } = item.answer
    return (
      <Screen scene="shore" topHeight={320}>
        <View style={{ gap: 14 }}>
          <Words
            title={safetyNews.answer.title}
            text={acted ? safetyNews.answer.acted : safetyNews.answer.nothing}
          />
          {name !== null && <Text color="soft">{safetyNews.answer.about(name)}</Text>}
        </View>
        <MainButton label={safetyNews.gotIt} onPress={onNext} />
      </Screen>
    )
  }
  if (item.kind === "wrong") {
    const { title, text, back, action } = safetyNews.wrong
    return (
      <Screen scene="sunrise" topHeight={400}>
        <Words
          title={title}
          text={item.decision.measure === "warning" ? text : `${text} ${back}`}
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
      <View style={{ gap: 4 }}>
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
              <LinkButton label={texts.decision.askAgain} onPress={onAppeal} />
            )}
            <LinkButton label={texts.rules.read} onPress={onRules} />
          </View>
        )}
        {item.kind === "photo" && (
          <LinkButton
            label={safetyNews.photo.action}
            onPress={onPhotos}
            style={{ alignSelf: "center" }}
          />
        )}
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
