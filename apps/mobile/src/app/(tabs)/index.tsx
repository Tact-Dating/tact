import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type ChatSummary,
  FaceCheckNeeded,
  type Feed,
  type FeedPerson,
  type Filters,
  LikeRefused,
  MessageId,
  NoteRefused,
  type ReportedPage,
  type UserId,
} from "@tact/api"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import * as Crypto from "expo-crypto"
import { useIsFocused, useRouter } from "expo-router"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { StyleSheet, View } from "react-native"
import Animated, { FadeIn } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import {
  blockedAtom,
  CHATS_KEY,
  chatsAtom,
  DIAMONDS_KEY,
  diamondsAtom,
  FEED_KEY,
  feedAtom,
  PROFILE_KEY,
  profileAtom,
  startedChatsAtom,
  TactApi,
} from "../../api.ts"
import { hoursOrMinutes, untilText } from "../../chat/timeLeft.ts"
import { FilterSheet } from "../../feed/FilterSheet.tsx"
import { isNearEnd } from "../../feed/isNearEnd.ts"
import { LIKE_TAKES } from "../../feed/LikeButton.tsx"
import { LoadingFeed } from "../../feed/LoadingFeed.tsx"
import { LocationInvitation } from "../../feed/LocationInvitation.tsx"
import { Match } from "../../feed/Match.tsx"
import { type Liked, mergeFeed, stillLiked } from "../../feed/mergeFeed.ts"
import { NoteSheet } from "../../feed/NoteSheet.tsx"
import { type PeopleHandle, PeopleRow } from "../../feed/PeopleRow.tsx"
import { PersonPages } from "../../feed/PersonPages.tsx"
import { passed } from "../../feed/passed.ts"
import { RestSheet } from "../../feed/RestSheet.tsx"
import { addSkips, noSkips, REST_AFTER } from "../../feed/skipsInRow.ts"
import { useLocation } from "../../feed/useLocation.ts"
import { useSkips } from "../../feed/useSkips.ts"
import { type Entry, hiddenPeople, isWaiting } from "../../offline/actions.ts"
import { notSavedAtom, outboxAtom, useSendBehind } from "../../offline/outbox.ts"
import { nothing } from "../../profile/shared.ts"
import { SafetySheet } from "../../safety/SafetySheet.tsx"
import { useLeaving } from "../../safety/useLeaving.ts"
import { useNoticeClosed } from "../../safety/useNoticeClosed.ts"
import { useOpenReport } from "../../safety/useOpenReport.ts"
import { askWhoIAmAtom, sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { LinkButton, MainButton } from "../../ui/Button.tsx"
import { Clock } from "../../ui/Clock.tsx"
import { Paper, TornEdge } from "../../ui/Paper.tsx"
import { loadAhead } from "../../ui/PhotoView.tsx"
import { Scene } from "../../ui/Scene.tsx"
import { useShapes } from "../../ui/shapes.ts"
import { On } from "../../ui/surface.tsx"
import { Problem, Text } from "../../ui/Text.tsx"
import { surfaces } from "../../ui/theme.ts"
import { useReducedMotion } from "../../ui/useReducedMotion.ts"
import { useKeepFresh } from "../../useKeepFresh.ts"
import { useLinger } from "../../useLinger.ts"

/** How long the first people take to come through the drawing, in milliseconds. */
const APPEAR = 400

/** Until the next person has taken the place of someone who was blocked, in milliseconds. */
const GO_ON = 500

/** How much of the last person stays above the end of the feed. */
const LAST_PART = 0.43

export default function PeopleTab() {
  const session = useAtomValue(sessionAtom)
  // Signed out: the welcome screen is moving in, and nothing can be loaded any more.
  if (session === null) return null
  return <People checked={session.me.faceCheck.state === "passed"} />
}

function People({ checked }: { checked: boolean }) {
  const texts = useTexts()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const result = useAtomValue(feedAtom)
  const refresh = useAtomRefresh(feedAtom)
  const refreshChats = useAtomRefresh(chatsAtom)
  const profile = useAtomValue(profileAtom)
  const send = useSendBehind()
  const sendNote = useAtomSet(TactApi.mutation("SendNote"), { mode: "promiseExit" })
  const diamonds = useAtomValue(diamondsAtom)
  const refreshDiamonds = useAtomRefresh(diamondsAtom)
  const setStarted = useAtomSet(startedChatsAtom)
  const saveFilters = useAtomSet(TactApi.mutation("SetFilters"), { mode: "promiseExit" })
  const tell = useAtomSet(notSavedAtom)
  useKeepFresh(feedAtom)
  useNoticeClosed(result)
  const askWhoIAm = useAtomSet(askWhoIAmAtom)
  const quietUntil = useAtomValue(sessionAtom)?.me.quietUntil ?? null

  const [size, setSize] = useState({ width: 0, height: 0 })
  const [filtering, setFiltering] = useState(false)
  const [match, setMatch] = useState<ChatSummary | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [writingTo, setWritingTo] = useState<FeedPerson | null>(null)
  const [notes, setNotes] = useState<ReadonlyMap<UserId, Note>>(new Map())
  const outbox = useAtomValue(outboxAtom)
  // Some can still wait for the internet from the last time.
  const [liked, setLiked] = useState(
    (): Liked =>
      new Map(
        outbox.flatMap(({ action }) => (action._tag === "Like" ? [[action.id, Date.now()]] : [])),
      ),
  )
  const [everyone, setPeople] = useState<ReadonlyArray<FeedPerson> | null>(null)
  const [newest, setNewest] = useState<Feed | null>(null)
  /** Whom the feed opens with. Null for its end, when they went past everyone already. */
  const [opening, setOpening] = useState<UserId | null>(null)
  /** They have just chosen other filters. */
  const filtered = useRef(false)
  /** Since they came close to the end, until the answer is there. */
  const [asksForMore, setAsksForMore] = useState(false)
  const answer = AsyncResult.isSuccess(result) ? result.value : null
  if (answer !== null && answer !== newest) {
    setNewest(answer)
    const still = stillLiked(liked, answer.people, waitingLikes(outbox), Date.now())
    setLiked(still)
    setPeople(mergeFeed(everyone ?? [], answer, still))
    setAsksForMore(false)
    if (everyone === null) {
      const next = answer.people.find(({ id }) => !answer.gonePast.includes(id))
      // After enough people for a day, other filters choose among those they went past.
      const again = filtered.current ? answer.people[0] : undefined
      setOpening((next ?? again)?.id ?? null)
      filtered.current = false
    }
  }
  // Someone they liked stays on the screen, but not after blocking them, here or in a chat.
  const blocked = useAtomValue(blockedAtom)
  const [held, setHeld] = useState<ReadonlyArray<FeedPerson> | null>(null)
  const allowed = useMemo(() => {
    const gone = hiddenPeople(outbox)
    const known = AsyncResult.isSuccess(blocked) ? blocked.value.map(({ id }) => id) : []
    return everyone?.filter(({ id }) => !gone.has(id) && !known.includes(id)) ?? null
  }, [everyone, blocked, outbox])
  const people = held ?? allowed
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  const { block } = useLeaving()
  const openReport = useOpenReport()

  const location = useLocation(newest)
  const row = useRef<PeopleHandle>(null)
  const { width, height } = size

  const inFront = useRef<UserId | null>(null)
  /** Undefined until the row says it. Null at the end. */
  const [front, setFront] = useState<UserId | null | undefined>(undefined)
  const { skip, tellNow } = useSkips()
  const inRow = useRef(noSkips)
  const [resting, setResting] = useState(false)
  const askForMore = useCallback(async () => {
    setAsksForMore(true)
    await tellNow()
    refresh()
  }, [tellNow, refresh])
  /** The last person when they asked for more, so that they don't ask again if nobody came. */
  const askedAfter = useRef<UserId | null>(null)
  const latest = useRef({ people, liked })
  latest.current = { people, liked }
  const onFront = useCallback(
    (id: UserId | null) => {
      const { people, liked } = latest.current
      const skipped = passed(people ?? [], inFront.current, id, liked)
      skip(skipped)
      inRow.current = addSkips(inRow.current, skipped, Date.now())
      // The end says it is over anyway.
      if (inRow.current.ids.size >= REST_AFTER && id !== null) {
        inRow.current = noSkips
        setResting(true)
      }
      const last = people?.at(-1)?.id ?? null
      if (isNearEnd(people ?? [], inFront.current, id) && askedAfter.current !== last) {
        askedAfter.current = last
        void askForMore()
      }
      inFront.current = id
      setFront(id)
    },
    [skip, askForMore],
  )
  // The people next to this one are drawn already, with all their photos.
  useEffect(() => {
    const at = people?.findIndex(({ id }) => id === front) ?? -1
    if (at === -1) return
    loadAhead(people?.slice(at + 2, at + 5).flatMap(({ photos }) => photos.slice(0, 1)) ?? [])
  }, [people, front])
  const fades = useReducedMotion()
  const failed = people === null && AsyncResult.isFailure(result) && !result.waiting
  const waits = useShapes(people === null && !failed)
  const isLoading = useLinger(people === null || waits, APPEAR)

  const focused = useIsFocused()
  const isAsking = filtering || match !== null || writingTo !== null || leaving !== null || resting
  const covered = !focused || isAsking

  const onLike = async (person: FeedPerson) => {
    if (!checked) return router.push("/face-check")
    setProblem(null)
    setLiked((now) => new Map(now).set(person.id, Date.now()))
    inRow.current = noSkips
    const seen = new Promise((resolve) => setTimeout(resolve, LIKE_TAKES))
    const outcome = await send({ _tag: "Like", id: person.id })
    if (outcome._tag !== "Refused") {
      await seen
      const match = outcome._tag === "Saved" ? outcome.sent.match : null
      if (match) {
        setStarted((all) => [...all, { ...match, silence: null }])
        refreshChats()
        return setMatch(match)
      }
      // Only if they are still looking at the same person.
      if (inFront.current === person.id) row.current?.goOn()
      return
    }
    setLiked((now) => new Map([...now].filter(([id]) => id !== person.id)))
    const { exit } = outcome
    const error = exit._tag === "Failure" ? Cause.squash(exit.cause) : null
    // A moderator may have asked for a new one.
    if (error instanceof FaceCheckNeeded) return router.push("/face-check")
    if (error instanceof LikeRefused) return showMissing(error.reason)
    setProblem(texts.problems.unreachable)
  }

  /** Opens what someone has to change before others can hear from them. */
  const showMissing = (reason: LikeRefused["reason"]) =>
    reason === "hidden"
      ? router.push("/who-sees-you")
      : router.push({ pathname: "/edit/[part]", params: { part: "photos" } })

  const onDiamond = (person: FeedPerson) => {
    if (!checked) return router.push("/face-check")
    setProblem(null)
    // The id stays with the note, so that sending it again can't cost a second diamond.
    if (!notes.has(person.id)) {
      const id = MessageId.make(Crypto.randomUUID())
      setNotes(new Map(notes).set(person.id, { id, text: "" }))
    }
    setWritingTo(person)
  }

  const onSendNote = async (person: FeedPerson, note: Note) => {
    const exit = await sendNote({
      payload: { id: note.id, to: person.id, text: note.text.trim() },
      reactivityKeys: [CHATS_KEY, DIAMONDS_KEY],
    })
    if (exit._tag === "Success") {
      inRow.current = noSkips
      const { chat } = exit.value
      if (chat) setStarted((all) => [...all, { ...chat, silence: "waiting" }])
      setWritingTo(null)
      // Should they meet again, a new note needs a diamond of its own.
      setNotes((now) => new Map([...now].filter(([id]) => id !== person.id)))
      setPeople((now) => now?.filter(({ id }) => id !== person.id) ?? null)
      router.push({ pathname: "/chat/[id]", params: { id: exit.value.chatId } })
      return null
    }
    const error = Cause.squash(exit.cause)
    if (error instanceof FaceCheckNeeded) {
      askWhoIAm((times) => times + 1)
      router.push("/face-check")
      return null
    }
    if (!(error instanceof NoteRefused)) return texts.diamonds.notSent
    if (error.reason === "notPossible") return texts.diamonds.notPossible
    if (error.reason === "quiet") {
      // The pause can have begun on another phone.
      askWhoIAm((times) => times + 1)
      const now = Date.now()
      return quietUntil !== null && quietUntil > now
        ? texts.missed.writeAgain(untilText(quietUntil, now, texts))
        : texts.diamonds.notPossible
    }
    // The button turns into the one that buys diamonds.
    if (error.reason === "noDiamonds") refreshDiamonds()
    else showMissing(error.reason)
    return null
  }

  const onBlock = (person: FeedPerson) => {
    // Otherwise they are gone before the next one can move in.
    setHeld(people)
    block(person.id)
    setLeaving(null)
    // Part of the last person would stay in sight above the end, so nobody glides there.
    if (fades || people?.at(-1)?.id === person.id) {
      setHeld(null)
      row.current?.fadeIn()
      return
    }
    row.current?.goOn()
    setTimeout(() => setHeld(null), GO_ON)
  }

  const show = async (filters: Filters) => {
    setFiltering(false)
    tell(null)
    // Whoever was there may not fit any more.
    setPeople(null)
    setFront(undefined)
    askedAfter.current = null
    const exit = await saveFilters({
      payload: { filters },
      reactivityKeys: [FEED_KEY, PROFILE_KEY],
    })
    filtered.current = exit._tag === "Success"
    if (exit._tag === "Success") return setLiked(new Map())
    setPeople(everyone)
    tell(texts.problems.notSaved)
  }

  const closeMatch = () => {
    // From now on they are in the chats.
    setPeople((now) => now?.filter((person) => person.id !== match?.peer.id) ?? null)
    setMatch(null)
  }

  const own = AsyncResult.isSuccess(profile) ? profile.value.details : nothing
  const onLikeNow = useRef(onLike)
  onLikeNow.current = onLike
  const pressLike = useCallback((person: FeedPerson) => void onLikeNow.current(person), [])
  const onDiamondNow = useRef(onDiamond)
  onDiamondNow.current = onDiamond
  const pressDiamond = useCallback((person: FeedPerson) => onDiamondNow.current(person), [])
  const note = writingTo === null ? undefined : notes.get(writingTo.id)
  const openFilters = useCallback(() => setFiltering(true), [])
  const openSafety = useCallback(
    (person: FeedPerson, open: ReportedPage) => setLeaving({ person, open }),
    [],
  )

  const isEmpty = people?.length === 0
  // The next person takes this place, so it is as high as they are.
  const endHeight = isEmpty || asksForMore ? height : Math.round(height * (1 - LAST_PART))
  return (
    <View
      style={{ flex: 1 }}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: Math.round(layout.height) })
      }
    >
      {focused && <Clock color="light" />}
      {isLoading && height > 0 && (
        <View style={StyleSheet.absoluteFill}>
          <LoadingFeed
            width={width}
            height={height}
            failed={failed}
            onAgain={refresh}
            onFilters={newest && openFilters}
          />
        </View>
      )}
      {people !== null && !waits && height > 0 && (
        <Animated.View entering={FadeIn.duration(APPEAR)} style={{ flex: 1 }}>
          <PeopleRow
            // The pages are made for one size.
            key={`${width} ${height}`}
            ref={row}
            people={people}
            height={height}
            endHeight={endHeight}
            start={front === undefined ? opening : front}
            onFront={onFront}
            renderPerson={(person, moves) => (
              <PersonPages
                person={person}
                own={own}
                width={width}
                height={height}
                inset={insets.top}
                liked={liked.has(person.id)}
                active={!covered && person.id === front}
                {...moves}
                onLike={pressLike}
                onDiamond={pressDiamond}
                onFilters={openFilters}
                onSafety={openSafety}
                note={
                  person.id === opening &&
                  location.invites && (
                    <LocationInvitation
                      top={insets.top + 60}
                      onContinue={() => void location.ask()}
                    />
                  )
                }
              />
            )}
            end={
              asksForMore ? (
                <LoadingFeed
                  width={width}
                  height={endHeight}
                  failed={AsyncResult.isFailure(result) && !result.waiting}
                  onAgain={() => void askForMore()}
                  onFilters={openFilters}
                />
              ) : (
                <End
                  height={endHeight}
                  empty={isEmpty}
                  moreAt={newest?.moreAt ?? null}
                  onChats={() => router.push("/chats")}
                  onFirst={() => row.current?.toFirst()}
                  onFilters={openFilters}
                />
              )
            }
          />
        </Animated.View>
      )}
      {problem !== null && (
        <Paper
          surface="paper"
          seed={16}
          style={{
            position: "absolute",
            top: insets.top + 60,
            left: 24,
            right: 24,
            paddingVertical: 14,
            paddingHorizontal: 18,
          }}
        >
          <Problem text={problem} />
        </Paper>
      )}
      {filtering && newest !== null && (
        <FilterSheet
          filters={newest.filters}
          hasLocation={newest.hasLocation}
          moreAt={newest.moreAt}
          onLocation={location.ask}
          onClose={() => setFiltering(false)}
          onShow={(filters) => void show(filters)}
        />
      )}
      {/* It goes away behind the shop, and is back with the same words after that. */}
      {focused && writingTo !== null && note !== undefined && (
        <NoteSheet
          text={note.text}
          isOut={AsyncResult.isSuccess(diamonds) && diamonds.value.balance === 0}
          onText={(text) => setNotes(new Map(notes).set(writingTo.id, { ...note, text }))}
          onSend={() => onSendNote(writingTo, note)}
          onBuy={() => router.push("/diamonds")}
          onClose={() => setWritingTo(null)}
        />
      )}
      {leaving !== null && (
        <SafetySheet
          onBlock={() => onBlock(leaving.person)}
          onReport={() => {
            setLeaving(null)
            openReport(leaving.person.id, leaving.open)
          }}
          onClose={() => setLeaving(null)}
        />
      )}
      {resting && (
        <RestSheet
          onChats={() => {
            setResting(false)
            router.push("/chats")
          }}
          onClose={() => setResting(false)}
        />
      )}
      {match !== null && (
        <Match
          chat={match}
          onClose={closeMatch}
          onTalk={() => {
            closeMatch()
            router.push({ pathname: "/chat/[id]", params: { id: match.id } })
          }}
        />
      )}
    </View>
  )
}

/** Whom someone may block or report, and the page of the profile they did it from. */
interface Leaving {
  readonly person: FeedPerson
  readonly open: ReportedPage
}

/** Likes that are not known to have reached the server. */
const waitingLikes = (entries: ReadonlyArray<Entry>): ReadonlySet<UserId> =>
  new Set(
    entries.flatMap((entry) =>
      entry.action._tag === "Like" && isWaiting(entry) ? [entry.action.id] : [],
    ),
  )

/** What someone writes to go with a diamond. */
interface Note {
  readonly id: MessageId
  readonly text: string
}

/** Comes after the last person. There is always a way on from here. */
function End({
  height,
  empty,
  moreAt,
  onFirst,
  onFilters,
  onChats,
}: {
  height: number
  /** There was nobody before it either. */
  empty: boolean
  /** When others come, if they saw enough for a day. */
  moreAt: number | null
  onFirst: () => void
  onFilters: () => void
  onChats: () => void
}) {
  const texts = useTexts()
  const { ground } = surfaces.night
  const isFull = moreAt !== null
  const text = isFull
    ? `${texts.feed.fullText(hoursOrMinutes(moreAt - Date.now(), texts))} ${texts.feed.onlyToday}`
    : texts.feed.endText
  const toFilters = [texts.feed.changeFilters, onFilters] as const
  // Without anybody here, other filters can still bring those from today back.
  const [other, onOther] =
    isFull && !empty ? ([texts.feed.rest.chats, onChats] as const) : toFilters
  return (
    <On surface="night">
      <View style={{ height, backgroundColor: ground }}>
        {/* Under the last person there is no room for a picture. */}
        {empty && (
          <View style={{ height: "46%", overflow: "hidden" }}>
            <Scene name="park" />
          </View>
        )}
        <View style={{ flex: 1, paddingTop: 24, paddingHorizontal: 24, paddingBottom: 28 }}>
          <TornEdge style={{ top: -11 }} />
          <Text look="title" accessibilityRole="header">
            {isFull ? texts.feed.full : texts.feed.end}
          </Text>
          <Text look="lead" color="soft" style={{ marginTop: 14 }}>
            {empty ? text : `${text} ${texts.feed.goBack}`}
          </Text>
          <View style={{ flex: 1, minHeight: 20 }} />
          {empty ? (
            <MainButton label={other} onPress={onOther} />
          ) : (
            <>
              <MainButton label={texts.feed.toFirst} onPress={onFirst} />
              <LinkButton
                label={other}
                onPress={onOther}
                style={{ alignSelf: "center", marginTop: 4 }}
              />
            </>
          )}
        </View>
      </View>
    </On>
  )
}
