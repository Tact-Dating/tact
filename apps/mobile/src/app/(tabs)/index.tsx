import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import {
  type ChatSummary,
  FaceCheckNeeded,
  type Feed,
  type FeedPerson,
  LikeRefused,
  type UserId,
} from "@tact/api"
import { Cause } from "effect"
import { AsyncResult } from "effect/reactivity"
import { useFocusEffect, useIsFocused, useRouter } from "expo-router"
import { useCallback, useLayoutEffect, useRef, useState } from "react"
import { FlatList, Platform, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { CHATS_KEY, feedAtom, profileAtom, TactApi } from "../../api.ts"
import { FilterSheet } from "../../feed/FilterSheet.tsx"
import { LocationInvitation } from "../../feed/LocationInvitation.tsx"
import { Match } from "../../feed/Match.tsx"
import { mergeFeed } from "../../feed/mergeFeed.ts"
import { PersonPages } from "../../feed/PersonPages.tsx"
import { useLocation } from "../../feed/useLocation.ts"
import { sessionAtom } from "../../session.ts"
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
  useFocusEffect(useCallback(() => refresh(), [refresh]))
  useOnReturn(refresh)

  const [size, setSize] = useState({ width: 0, height: 0 })
  const [filtering, setFiltering] = useState(false)
  const [match, setMatch] = useState<ChatSummary | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [liked, setLiked] = useState<ReadonlySet<UserId>>(new Set())
  const [people, setPeople] = useState<ReadonlyArray<FeedPerson> | null>(null)
  const [newest, setNewest] = useState<Feed | null>(null)
  const answer = AsyncResult.isSuccess(result) ? result.value : null
  if (answer !== null && answer !== newest) {
    setNewest(answer)
    setPeople(mergeFeed(people ?? [], answer.people, liked))
  }

  const location = useLocation(newest?.hasLocation ?? null)
  const list = useRef<FlatList<FeedPerson>>(null)
  const { width, height } = size
  const goTo = (at: number, animated: boolean) =>
    list.current?.scrollToOffset({ offset: at * height, animated })

  // When someone above leaves the feed, whoever is on the screen has to stay there.
  const inFront = useRef<UserId | null>(null)
  const [front, setFront] = useState<UserId | null>(null)
  const focused = useIsFocused()
  const covered = !focused || filtering || match !== null
  const before = useRef(people)
  useLayoutEffect(() => {
    const was = before.current?.findIndex((person) => person.id === inFront.current) ?? -1
    const now = people?.findIndex((person) => person.id === inFront.current) ?? -1
    before.current = people
    if (now >= 0 && was !== now) {
      list.current?.scrollToOffset({ offset: now * height, animated: false })
    }
  }, [people, height])

  const onLike = async (person: FeedPerson) => {
    if (!checked) return router.push("/face-check")
    setProblem(null)
    setLiked((now) => new Set(now).add(person.id))
    const exit = await like({ payload: { id: person.id }, reactivityKeys: [CHATS_KEY] })
    if (exit._tag === "Success") {
      if (exit.value.match) return setMatch(exit.value.match)
      const at = people?.findIndex(({ id }) => id === person.id) ?? -1
      // Only if they are still looking at the same person.
      if (at >= 0 && inFront.current === person.id) goTo(at + 1, true)
      return
    }
    setLiked((now) => new Set([...now].filter((id) => id !== person.id)))
    const error = Cause.squash(exit.cause)
    if (error instanceof FaceCheckNeeded) return router.push("/face-check")
    if (error instanceof LikeRefused) {
      return error.reason === "hidden"
        ? router.push("/who-sees-you")
        : router.push({ pathname: "/edit/[part]", params: { part: "photos" } })
    }
    setProblem(texts.problems.unreachable)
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
        <FlatList
          // The pages are made for one size.
          key={`${width} ${height}`}
          ref={list}
          data={people}
          keyExtractor={(person) => person.id}
          extraData={[liked, ownTastes, location.invites, front, covered]}
          renderItem={({ item, index }) => (
            <PersonPages
              person={item}
              ownTastes={ownTastes}
              width={width}
              height={height}
              inset={insets.top}
              liked={liked.has(item.id)}
              active={!covered && item.id === (front ?? people[0]?.id)}
              onLike={pressLike}
              onFilters={openFilters}
              note={
                index === 0 &&
                location.invites && (
                  <LocationInvitation
                    top={insets.top + 60}
                    onContinue={() => void location.ask()}
                  />
                )
              }
            />
          )}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          initialNumToRender={2}
          windowSize={3}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          // The end is not as high as a person, so it needs its own place to stop.
          // Browsers know only whole pages, and stop there on their own.
          {...(Platform.OS === "web"
            ? { pagingEnabled: true }
            : {
                snapToOffsets: [
                  ...people.map((_, at) => at * height),
                  ...(isEmpty ? [] : [(people.length - 1) * height + endHeight]),
                ],
                disableIntervalMomentum: true,
                decelerationRate: "fast",
              })}
          scrollEventThrottle={32}
          onScroll={({ nativeEvent }) => {
            const at = Math.round(nativeEvent.contentOffset.y / height)
            inFront.current = people[at]?.id ?? null
            setFront(inFront.current)
          }}
          onLayout={() => {
            inFront.current ??= people[0]?.id ?? null
          }}
          ListFooterComponent={
            <End
              height={endHeight}
              empty={isEmpty}
              onFirst={() => goTo(0, true)}
              onFilters={openFilters}
            />
          }
        />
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
          onSaved={() => {
            setFiltering(false)
            setLiked(new Set())
            setPeople(null)
            inFront.current = null
            setFront(null)
          }}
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
