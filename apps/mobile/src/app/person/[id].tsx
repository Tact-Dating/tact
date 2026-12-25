import { useAtomValue } from "@effect/atom-react"
import { hasWithdrawn, type ReportedPage, UserId } from "@tact/api"
import { Schema } from "effect"
import { Redirect, useIsFocused, useLocalSearchParams, useRouter } from "expo-router"
import { useState } from "react"
import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { personAtom, profileAtom, startedChatsAtom } from "../../api.ts"
import { useChats } from "../../chat/useChats.ts"
import { LoadingFeed } from "../../feed/LoadingFeed.tsx"
import { OnePerson } from "../../feed/OnePerson.tsx"
import { inboxAtom } from "../../inbox/atoms.ts"
import { nothing } from "../../profile/shared.ts"
import { SafetySheet } from "../../safety/SafetySheet.tsx"
import { useLeaving } from "../../safety/useLeaving.ts"
import { useOpenReport } from "../../safety/useOpenReport.ts"
import { sessionAtom } from "../../session.ts"
import { useShownName, useTexts } from "../../texts/useTexts.ts"
import { MainButton } from "../../ui/Button.tsx"
import { Clock } from "../../ui/Clock.tsx"
import { Screen } from "../../ui/Screen.tsx"
import { useShapes } from "../../ui/shapes.ts"
import { Text } from "../../ui/Text.tsx"
import { useLoaded } from "../../useLoaded.ts"

const isUserId = Schema.is(UserId)

/** The profile of someone they have a chat with, or who is there because of a link. */
export default function PersonRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const session = useAtomValue(sessionAtom)
  if (session === null || hasWithdrawn(session.me) || !isUserId(id)) return <Redirect href="/" />
  return <Person id={id} />
}

function Person({ id }: { id: UserId }) {
  const texts = useTexts()
  const shown = useShownName()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const focused = useIsFocused()
  const [size, setSize] = useState({ width: 0, height: 0 })
  const { value: loaded, failed, again } = useLoaded(personAtom(id), { fresh: true })
  const { value: profile } = useLoaded(profileAtom)
  const started = useAtomValue(startedChatsAtom)
  const { value: chats = [] } = useChats()
  const shared = [...chats, ...started].filter(({ peer }) => peer.id === id)
  const listed = shared[0] && shown(shared[0].peer.name)
  // The other person can say goodbye or block while this is open.
  const { gone } = useAtomValue(inboxAtom)
  const isOver = shared.length > 0 && shared.every((chat) => gone.has(chat.id))
  const newest = isOver ? null : loaded
  /** The page they were on when they opened the sheet. Null without a sheet. */
  const [choosing, setChoosing] = useState<ReportedPage | null>(null)
  const openReport = useOpenReport()
  const { block, ...asking } = useLeaving()
  const [blocking, setBlocking] = useState(false)

  // After a block the server has nothing more to show, but this screen still slides away.
  const [last, setLast] = useState({ person: newest, name: listed })
  if (!blocking && (last.person !== newest || last.name !== listed)) {
    setLast({ person: newest, name: listed })
  }
  const { person, name } = blocking ? last : { person: newest, name: listed }
  const waits = useShapes(newest === undefined && !failed)

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/chats"))
  if (person === null) {
    return (
      <Screen surface="night" scene="night">
        <View style={{ gap: 14 }}>
          <Text look="title" accessibilityRole="header">
            {texts.person.goneTitle}
          </Text>
          <Text look="lead" color="soft">
            {texts.person.goneText}
          </Text>
        </View>
        <MainButton label={texts.common.back} onPress={goBack} />
      </Screen>
    )
  }
  const { width, height } = size
  return (
    <View
      style={{ flex: 1, pointerEvents: blocking ? "none" : "auto" }}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize({ width: layout.width, height: Math.round(layout.height) })
      }
    >
      <Clock color="light" />
      {height > 0 &&
        (person === undefined || waits ? (
          <LoadingFeed
            width={width}
            height={height}
            failed={failed}
            onAgain={again}
            onFilters={null}
            onBack={goBack}
          />
        ) : (
          <OnePerson
            // The pages are made for one size.
            key={`${width} ${height}`}
            person={person}
            name={name}
            own={profile?.details ?? nothing}
            width={width}
            height={height}
            inset={insets.top}
            active={focused && choosing === null}
            onBack={goBack}
            onSafety={(_, open) => setChoosing(open)}
          />
        ))}
      {choosing !== null && (
        <SafetySheet
          {...asking}
          hasChat={shared.length > 0}
          onBlock={async () => {
            setBlocking(true)
            if (!(await block(id))) return setBlocking(false)
            setChoosing(null)
            router.dismissTo("/chats")
          }}
          onReport={() => {
            setChoosing(null)
            openReport(id, choosing)
          }}
          onClose={() => setChoosing(null)}
        />
      )}
    </View>
  )
}
