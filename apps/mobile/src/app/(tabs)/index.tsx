import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type ChatSummary,
  FaceCheckNeeded,
  type Feed,
  type FeedPerson,
  type Filters,
  LikeRefused,
  type UserId,
} from "@tact/api"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useIsFocused, useRouter } from "expo-router"
import { useCallback, useMemo, useRef, useState } from "react"
import { ActivityIndicator, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { notSavedAtom } from "../../ahead.ts"
import {
  blockedAtom,
  CHATS_KEY,
  FEED_KEY,
  feedAtom,
  PROFILE_KEY,
  profileAtom,
  TactApi,
} from "../../api.ts"
import { FilterSheet } from "../../feed/FilterSheet.tsx"
import { LocationInvitation } from "../../feed/LocationInvitation.tsx"
import { Match } from "../../feed/Match.tsx"
import { mergeFeed } from "../../feed/mergeFeed.ts"
import { type PeopleHandle, PeopleRow } from "../../feed/PeopleRow.tsx"
import { PersonPages } from "../../feed/PersonPages.tsx"
import { useLocation } from "../../feed/useLocation.ts"
import { SafetySheet } from "../../safety/SafetySheet.tsx"
import { useLeaving } from "../../safety/useLeaving.ts"
import { useNoticeClosed } from "../../safety/useNoticeClosed.ts"
import { askWhoIAmAtom, sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { LinkButton, MainButton } from "../../ui/Button.tsx"
import { Problem, Text } from "../../ui/Text.tsx"
import { colors } from "../../ui/theme.ts"
import { useOnReturn } from "../../useOnReturn.ts"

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
  const profile = useAtomValue(profileAtom)
  const like = useAtomSet(TactApi.mutation("Like"), { mode: "promiseExit" })
  const saveFilters = useAtomSet(TactApi.mutation("SetFilters"), { mode: "promiseExit" })
  const tell = useAtomSet(notSavedAtom)
  useFocusEffect(useCallback(() => refresh(), [refresh]))
  useOnReturn(refresh)
  useNoticeClosed(result)
  const askWhoIAm = useAtomSet(askWhoIAmAtom)

  const [size, setSize] = useState({ width: 0, height: 0 })
  const [filtering, setFiltering] = useState(false)
  const [match, setMatch] = useState<ChatSummary | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [liked, setLiked] = useState<ReadonlySet<UserId>>(new Set())
  const [everyone, setPeople] = useState<ReadonlyArray<FeedPerson> | null>(null)
  const [newest, setNewest] = useState<Feed | null>(null)
  const answer = AsyncResult.isSuccess(result) ? result.value : null
  if (answer !== null && answer !== newest) {
    setNewest(answer)
    setPeople(mergeFeed(everyone ?? [], answer.people, liked))
  }
  // Someone they liked stays on the screen, but not after blocking them, here or in a chat.
  const blocked = useAtomValue(blockedAtom)
  const people = useMemo(() => {
    const gone = AsyncResult.isSuccess(blocked) ? blocked.value.map(({ id }) => id) : []
    return everyone?.filter(({ id }) => !gone.includes(id)) ?? null
  }, [everyone, blocked])
  const [leaving, setLeaving] = useState<FeedPerson | null>(null)
  const { block, ...asking } = useLeaving()

  const location = useLocation(newest?.hasLocation ?? null)
  const row = useRef<PeopleHandle>(null)
  const { width, height } = size

  const inFront = useRef<UserId | null>(null)
  const [front, setFront] = useState<UserId | null>(null)
  const onFront = useCallback((id: UserId | null) => {
    inFront.current = id
    setFront(id)
  }, [])
  const focused = useIsFocused()
  const covered = !focused || filtering || match !== null || leaving !== null

  const onLike = async (person: FeedPerson) => {
    if (!checked) return router.push("/face-check")
    setProblem(null)
    setLiked((now) => new Set(now).add(person.id))
    const exit = await like({ payload: { id: person.id }, reactivityKeys: [CHATS_KEY] })
    if (exit._tag === "Success") {
      if (exit.value.match) return setMatch(exit.value.match)
      // Only if they are still looking at the same person.
      if (inFront.current === person.id) row.current?.goOn()
      return
    }
    setLiked((now) => new Set([...now].filter((id) => id !== person.id)))
    const error = Cause.squash(exit.cause)
    if (error instanceof FaceCheckNeeded) {
      // A moderator may have asked for a new one.
      askWhoIAm((times) => times + 1)
      return router.push("/face-check")
    }
    if (error instanceof LikeRefused) {
      return error.reason === "hidden"
        ? router.push("/who-sees-you")
        : router.push({ pathname: "/edit/[part]", params: { part: "photos" } })
    }
    setProblem(texts.problems.unreachable)
  }

  const show = async (filters: Filters) => {
    setFiltering(false)
    tell(null)
    // Whoever was there may not fit any more.
    setPeople(null)
    const exit = await saveFilters({
      payload: { filters },
      reactivityKeys: [FEED_KEY, PROFILE_KEY],
    })
    if (exit._tag === "Success") return setLiked(new Set())
    setPeople(everyone)
    tell(texts.problems.notSaved)
  }

  const closeMatch = () => {
    // From now on they are in the chats.
    setPeople((now) => now?.filter((person) => person.id !== match?.peer.id) ?? null)
    setMatch(null)
  }

  const ownTastes = AsyncResult.isSuccess(profile) ? profile.value.details.tastes : NOTHING
  const onLikeNow = useRef(onLike)
  onLikeNow.current = onLike
  const pressLike = useCallback((person: FeedPerson) => void onLikeNow.current(person), [])
  const openFilters = useCallback(() => setFiltering(true), [])

  const isEmpty = people?.length === 0
  const endHeight = isEmpty ? height : Math.round(height * (1 - LAST_PART))
  return (
    <View
      style={{ flex: 1 }}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: Math.round(layout.height) })
      }
    >
      {people !== null && height > 0 && (
        <PeopleRow
          // The pages are made for one size.
          key={`${width} ${height}`}
          ref={row}
          people={people}
          height={height}
          endHeight={endHeight}
          start={front}
          onFront={onFront}
          renderPerson={(person, moves) => (
            <PersonPages
              person={person}
              ownTastes={ownTastes}
              width={width}
              height={height}
              inset={insets.top}
              liked={liked.has(person.id)}
              active={!covered && person.id === front}
              {...moves}
              onLike={pressLike}
              onFilters={openFilters}
              onSafety={setLeaving}
              note={
                person === people[0] &&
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
            <End
              height={endHeight}
              empty={isEmpty}
              onFirst={() => row.current?.toFirst()}
              onFilters={openFilters}
            />
          }
        />
      )}
      {people === null && !AsyncResult.isFailure(result) && (
        <View style={{ flex: 1, justifyContent: "center" }}>
          <ActivityIndicator color={colors.quiet} />
        </View>
      )}
      {people === null && AsyncResult.isFailure(result) && (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
          <Text color={colors.quiet} style={{ textAlign: "center" }}>
            {texts.common.unreachable}
          </Text>
          <LinkButton label={texts.common.tryAgain} onPress={refresh} />
        </View>
      )}
      {problem !== null && (
        <View
          style={{
            position: "absolute",
            top: insets.top + 60,
            left: 24,
            right: 24,
            padding: 14,
            borderRadius: 18,
            backgroundColor: colors.notice,
          }}
        >
          <Problem text={problem} />
        </View>
      )}
      {filtering && newest !== null && (
        <FilterSheet
          filters={newest.filters}
          hasLocation={newest.hasLocation}
          onLocation={() => void location.ask()}
          onClose={() => setFiltering(false)}
          onShow={(filters) => void show(filters)}
        />
      )}
      {leaving !== null && (
        <SafetySheet
          {...asking}
          onBlock={async () => {
            if (await block(leaving.id)) setLeaving(null)
          }}
          onReport={() => {
            setLeaving(null)
            router.push({ pathname: "/report/[id]", params: { id: leaving.id } })
          }}
          onClose={() => setLeaving(null)}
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

const NOTHING = [] as const

/** Comes after the last person. There is always a way on from here. */
function End({
  height,
  empty,
  onFirst,
  onFilters,
}: {
  height: number
  /** There was nobody before it either. */
  empty: boolean
  onFirst: () => void
  onFilters: () => void
}) {
  const texts = useTexts()
  return (
    <View
      style={{
        height,
        justifyContent: "center",
        paddingHorizontal: 24,
        backgroundColor: colors.ground,
      }}
    >
      <Text look="title" accessibilityRole="header" style={{ textAlign: "center" }}>
        {texts.feed.end}
      </Text>
      <Text
        color={colors.quiet}
        style={{
          alignSelf: "center",
          maxWidth: 300,
          marginTop: 12,
          marginBottom: 24,
          textAlign: "center",
        }}
      >
        {empty ? texts.feed.endText : `${texts.feed.endText} ${texts.feed.goBack}`}
      </Text>
      {empty ? (
        <MainButton label={texts.feed.changeFilters} onPress={onFilters} />
      ) : (
        <>
          <MainButton label={texts.feed.toFirst} onPress={onFirst} />
          <LinkButton
            label={texts.feed.changeFilters}
            onPress={onFilters}
            style={{ alignSelf: "center", marginTop: 6 }}
          />
        </>
      )}
    </View>
  )
}
