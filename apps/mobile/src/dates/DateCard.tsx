import type { ChatDate, UserId } from "@tact/api"
import type { ReactNode } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, SmallButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Scene, type SceneName } from "../ui/Scene.tsx"
import { Text } from "../ui/Text.tsx"
import { useNow } from "../useNow.ts"
import { agreedWhen, longWhen, weAskText } from "./days.ts"
import { ideaScenes } from "./stickers.ts"

export interface DateActions {
  readonly onAnswer: (yes: boolean) => void
  readonly onTakeBack: () => void
  /** Opens the sheet, with what they asked before or for another date. */
  readonly onAsk: () => void
  readonly onDetails: () => void
}

/** Where a date stands between the messages. */
export function DateCard({
  date,
  me,
  name,
  connected,
  onAnswer,
  onTakeBack,
  onAsk,
  onDetails,
}: DateActions & { date: ChatDate; me: UserId | null; name: string; connected: boolean }) {
  const texts = useTexts()
  const now = useNow()
  const { state, startsAt, idea, place } = date
  // Always the same edge for the same date.
  const seed = (startsAt / 3_600_000) % 50

  if (state === "declined" || state === "cancelled") {
    const mine = date.endedBy === me
    const line = {
      declined: mine ? texts.dates.youSaidNo : texts.dates.theySaidNo(name),
      cancelled: mine ? texts.dates.youCancelled : texts.dates.theyCancelled(name),
    }[state]
    return (
      <Text look="small" color="soft" style={{ textAlign: "center", paddingVertical: 8 }}>
        {line}
      </Text>
    )
  }

  if (state === "agreed" && date.bothLiked) {
    return (
      <Card scene="couple" seed={seed}>
        <Title>{texts.dates.bothLiked}</Title>
        <Text style={{ marginTop: 8, marginBottom: 16 }}>{texts.dates.bothLikedText}</Text>
        <SmallButton label={texts.dates.planNext} onPress={onAsk} />
      </Card>
    )
  }

  // Without one of the four ideas, their own words are the title.
  const title = idea === null ? place || texts.dates.justMeet : texts.dates.ideas[idea]
  const scene = idea === null ? "river" : ideaScenes[idea]
  const when = state === "agreed" ? agreedWhen : longWhen
  const about = (
    <Text style={{ marginTop: 8, marginBottom: 16 }}>
      {[when(startsAt, now, texts), idea !== null && place].filter(Boolean).join("\n")}
    </Text>
  )

  if (state === "agreed") {
    return (
      <View>
        <Card scene={scene} seed={seed}>
          <Label>{texts.dates.itsADate}</Label>
          <Title>{title}</Title>
          {about}
          <SmallButton main={false} label={texts.dates.details} onPress={onDetails} />
        </Card>
        {startsAt > now && (
          <View style={{ gap: 8, paddingTop: 6, paddingBottom: 10, paddingHorizontal: 8 }}>
            {date.stillOnFrom !== null && now < date.stillOnFrom && (
              <Next text={weAskText(date.stillOnFrom, texts)} />
            )}
            <Next text={texts.dates.tellFriend} />
          </View>
        )}
      </View>
    )
  }

  const mine = date.askedBy === me
  return (
    <Card scene={scene} seed={seed} quiet={mine}>
      <Label>{mine ? texts.dates.youAsk(name) : texts.dates.theyAsk(name)}</Label>
      <Title>{title}</Title>
      {about}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {mine ? (
          <>
            <LinkButton
              label={texts.dates.takeBack}
              disabled={!connected}
              onPress={onTakeBack}
              style={{ flexGrow: 1, alignItems: "center" }}
            />
            <SmallButton
              main={false}
              label={texts.dates.change}
              onPress={onAsk}
              style={{ flexGrow: 1 }}
            />
          </>
        ) : (
          <>
            <SmallButton
              main={false}
              label={texts.dates.no}
              disabled={!connected}
              onPress={() => onAnswer(false)}
              style={{ flexGrow: 1 }}
            />
            <SmallButton
              label={texts.dates.yes}
              disabled={!connected}
              onPress={() => onAnswer(true)}
              style={{ flexGrow: 1 }}
            />
          </>
        )}
      </View>
    </Card>
  )
}

/** What comes next, under the card. */
const Next = ({ text }: { text: string }) => (
  <View style={{ flexDirection: "row", gap: 12 }}>
    <Tick />
    <Text style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>{text}</Text>
  </View>
)

const Label = ({ children }: { children: string }) => (
  <Text look="label" style={{ fontSize: 15 }}>
    {children}
  </Text>
)

const Title = ({ children }: { children: string }) => (
  <Text look="step" style={{ marginTop: 2 }}>
    {children}
  </Text>
)

/** Yellow paper with a picture. An own question that waits is on the paper of the messages. */
const Card = ({
  scene,
  seed,
  quiet = false,
  children,
}: {
  scene: SceneName
  seed: number
  quiet?: boolean
  children: ReactNode
}) => (
  <Paper
    surface={quiet ? "mint" : "butter"}
    seed={seed}
    tilt={quiet ? 0.6 : -0.8}
    style={{ marginVertical: 10, padding: 7 }}
  >
    <View style={{ aspectRatio: 370 / 172, overflow: "hidden" }}>
      <Scene name={scene} />
    </View>
    <View style={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View>
  </Paper>
)
