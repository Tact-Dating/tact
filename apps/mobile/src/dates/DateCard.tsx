import { useAtom } from "@effect/atom-react"
import { type ChatDate, canSayHere, openTimes, type Photo, type Spot, type UserId } from "@tact/api"
import type { ReactNode, Ref } from "react"
import { View, type ViewInstance } from "react-native"
import { profileAtom } from "../api.ts"
import { PlaceLink } from "../places/PlaceLink.tsx"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, SmallButton } from "../ui/Button.tsx"
import { Tick } from "../ui/icons.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Scene, type SceneName } from "../ui/Scene.tsx"
import { Text } from "../ui/Text.tsx"
import { useLoaded } from "../useLoaded.ts"
import { useNow } from "../useNow.ts"
import { Answering, OfferedTimes } from "./Answering.tsx"
import { Faces, ImHere } from "./Arriving.tsx"
import { byItselfAtom } from "./byItself.ts"
import { agreedWhen, longWhen, weAskText } from "./days.ts"
import { askedTitle, sceneOf, seedOf, titleOf } from "./looks.ts"
import { OfferByItself } from "./OfferByItself.tsx"
import { useImHere } from "./useImHere.ts"

export interface DateActions {
  /** Yes to one of the times, or no. */
  readonly onAnswer: (startsAt: number | null) => void
  /** Something else instead of what they were asked. Null while they can't ask for a date. */
  readonly onSuggest: (() => void) | null
  readonly onTakeBack: () => void
  /** Opens the sheet, with what they asked before or for another date. */
  readonly onAsk: () => void
  readonly onDetails: () => void
  /** Shows the place on a map. */
  readonly onMap: () => void
  /** Shows all of it, while the card is out of sight. */
  readonly onOpen: () => void
  /** Their phone has seen that they are at the place. */
  readonly onHere: () => void
  readonly photo: Photo | null | undefined
}

/** Where a date stands between the messages. */
export function DateCard({
  date,
  me,
  name,
  onAnswer,
  onSuggest,
  onTakeBack,
  onAsk,
  onDetails,
  onMap,
  onHere,
  photo,
  cardRef,
}: Omit<DateActions, "onOpen"> & {
  date: ChatDate
  me: UserId | null
  name: string
  /** Only the paper, without what comes under it. */
  cardRef?: Ref<ViewInstance>
}) {
  const texts = useTexts()
  const now = useNow()
  const [byItself, setByItself] = useAtom(byItselfAtom)
  const { state, startsAt, idea, place } = date
  const seed = seedOf(date)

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
      <Card cardRef={cardRef} scene="couple" seed={seed}>
        <Title>{texts.dates.bothLiked}</Title>
        <Text style={{ marginTop: 8, marginBottom: 16 }}>{texts.dates.bothLikedText}</Text>
        <SmallButton label={texts.dates.planNext} onPress={onAsk} />
      </Card>
    )
  }

  const title = titleOf(date, texts)
  const scene = sceneOf(date)
  const times = state === "asked" ? openTimes(date, now) : []
  const several = times.length > 1
  const when =
    state === "agreed"
      ? agreedWhen(startsAt, now, texts)
      : !several && longWhen(times[0] ?? startsAt, now, texts)
  const lines = [when, idea !== null && place].filter(Boolean).join("\n")
  const about = (
    <View
      style={{
        marginTop: lines === "" ? 0 : 8,
        marginBottom: date.spot !== null ? 8 : lines === "" ? 10 : 16,
      }}
    >
      {lines !== "" && <Text>{lines}</Text>}
      <PlaceLink date={date} onMap={onMap} style={{ alignSelf: "flex-start" }} />
    </View>
  )

  if (state === "agreed" && canSayHere(date, now) && date.spot !== null) {
    return (
      <AboutToBegin
        spot={date.spot}
        iAm={date.hereBy.some((id) => id === me)}
        theyAre={date.hereBy.some((id) => id !== me)}
        name={name}
        photo={photo ?? null}
        onHere={onHere}
        card={(below) => (
          <Card cardRef={cardRef} scene={scene} seed={seed} low>
            <Label>{texts.dates.itsADate}</Label>
            <Title>{title}</Title>
            {about}
            {below}
          </Card>
        )}
      >
        {/* Until it begins they can still cancel. */}
        {startsAt > now && (
          <LinkButton
            label={texts.dates.details}
            onPress={onDetails}
            style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}
          />
        )}
      </AboutToBegin>
    )
  }

  if (state === "agreed") {
    return (
      <View>
        <Card cardRef={cardRef} scene={scene} seed={seed}>
          <Label>{texts.dates.itsADate}</Label>
          <Title>{title}</Title>
          {about}
          <SmallButton main={false} label={texts.dates.details} onPress={onDetails} />
        </Card>
        {startsAt > now && date.spot !== null && byItself === null && <OfferByItself name={name} />}
        {startsAt > now && (date.spot === null || byItself !== null) && (
          <View style={{ gap: 8, paddingTop: 6, paddingBottom: 10, paddingHorizontal: 8 }}>
            {date.stillOnFrom !== null && now < date.stillOnFrom && (
              <Next text={weAskText(date.stillOnFrom, texts)} />
            )}
            {date.spot !== null &&
              (byItself === "yes" ? (
                <Next
                  text={texts.dates.weTapHere}
                  link={{ label: texts.dates.tapMyself, onPress: () => setByItself("no") }}
                />
              ) : (
                <Next text={texts.dates.tapHere} />
              ))}
            <Next text={texts.dates.cancelInTime} />
            <Next text={texts.dates.tellFriend} />
          </View>
        )}
      </View>
    )
  }

  const mine = date.askedBy === me
  return (
    <Card cardRef={cardRef} scene={scene} seed={seed} quiet={mine}>
      <Label>{askedTitle(date, me, name, texts)}</Label>
      <Title>{title}</Title>
      {about}
      {mine ? (
        <>
          {several && (
            <View style={{ gap: 10, marginBottom: 12 }}>
              <Text style={{ fontSize: 15, lineHeight: 21 }}>{texts.dates.theyPickOne(name)}</Text>
              <OfferedTimes times={times} />
            </View>
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <LinkButton
              label={texts.dates.takeBack}
              onPress={onTakeBack}
              style={{ flexGrow: 1, alignItems: "center" }}
            />
            <SmallButton
              main={false}
              label={texts.dates.change}
              onPress={onAsk}
              style={{ flexGrow: 1 }}
            />
          </View>
        </>
      ) : (
        <Answering date={date} onAnswer={onAnswer} onSuggest={onSuggest} />
      )}
    </Card>
  )
}

/** Around the time of the date, when both can show that they came. */
function AboutToBegin({
  spot,
  iAm,
  theyAre,
  name,
  photo,
  onHere,
  card,
  children,
}: {
  spot: Spot
  iAm: boolean
  theyAre: boolean
  name: string
  photo: Photo | null
  onHere: () => void
  card: (below: ReactNode) => ReactNode
  children: ReactNode
}) {
  const { dates } = useTexts()
  const { value: profile } = useLoaded(profileAtom)
  const here = useImHere(spot, onHere)
  const [byItself, setByItself] = useAtom(byItselfAtom)
  const tapsForThem = !iAm && byItself === "yes"
  const note = !iAm
    ? here.problem === "far"
      ? dates.writeIfLate(name)
      : tapsForThem
        ? dates.lockNow
        : null
    : theyAre
      ? dates.enjoy
      : dates.seesYou(name)
  return (
    <View style={{ paddingBottom: 10 }}>
      {card(
        iAm ? (
          <Faces mine={profile?.photos[0] ?? null} theirs={photo} name={name} theyAre={theyAre} />
        ) : (
          <ImHere here={here} theyAre={theyAre ? dates.theyAreHere(name) : null} />
        ),
      )}
      <View style={{ paddingHorizontal: 6, paddingTop: 4 }}>
        {note !== null && (
          <Text color="soft" style={{ fontSize: 15, lineHeight: 22 }}>
            {note}
          </Text>
        )}
        {tapsForThem && (
          <LinkButton
            label={dates.tapMyself}
            onPress={() => setByItself("no")}
            style={{ alignSelf: "flex-start", paddingHorizontal: 0 }}
          />
        )}
      </View>
      {!iAm && !tapsForThem && <OfferByItself besideTap name={name} />}
      <View style={{ paddingHorizontal: 6 }}>{children}</View>
    </View>
  )
}

/** What comes next, under the card. */
const Next = ({
  text,
  link,
}: {
  text: string
  link?: { readonly label: string; readonly onPress: () => void }
}) => (
  <View style={{ flexDirection: "row", gap: 12 }}>
    <Tick />
    <View style={{ flex: 1 }}>
      <Text style={{ fontSize: 15, lineHeight: 21 }}>{text}</Text>
      {link && <LinkButton {...link} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} />}
    </View>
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
  low = false,
  cardRef,
  children,
}: {
  scene: SceneName
  seed: number
  quiet?: boolean
  /** With less of the picture, because more stands below. */
  low?: boolean
  cardRef: Ref<ViewInstance> | undefined
  children: ReactNode
}) => (
  // Android measures only what is a view of its own.
  <View ref={cardRef} collapsable={false}>
    <Paper
      surface={quiet ? "mint" : "butter"}
      seed={seed}
      tilt={quiet ? 0.6 : -0.8}
      style={{ marginVertical: 10, padding: 7 }}
    >
      <View style={{ aspectRatio: 370 / (low ? 118 : 172), overflow: "hidden" }}>
        <Scene name={scene} position={low ? { top: "82%" } : "center"} />
      </View>
      <View style={{ paddingTop: 16, paddingHorizontal: 14, paddingBottom: 14 }}>{children}</View>
    </Paper>
  </View>
)
