import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import type { Me, MyProfile } from "@tact/api"
import { AsyncResult } from "effect/reactivity"
import { useRouter } from "expo-router"
import { Image, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { diamondsAtom, profileAtom } from "../../api.ts"
import { SERVER_URL } from "../../server.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { LinkButton, SmallButton } from "../../ui/Button.tsx"
import { CogButton } from "../../ui/icons.tsx"
import { Portrait } from "../../ui/Portrait.tsx"
import { Row } from "../../ui/Row.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors } from "../../ui/theme.ts"
import { useOnReturn } from "../../useOnReturn.ts"

/** The own profile. */
export default function You() {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const session = useAtomValue(sessionAtom)
  const result = useAtomValue(profileAtom)
  const refresh = useAtomRefresh(profileAtom)
  // A photo can be through its check by now.
  useOnReturn(refresh)
  if (session === null) return null
  return (
    <ScrollView
      alwaysBounceVertical={false}
      contentContainerStyle={{
        flexGrow: 1,
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        paddingTop: insets.top + 8,
        paddingHorizontal: 24,
        paddingBottom: 12,
      }}
    >
      <View style={{ alignItems: "flex-end" }}>
        <CogButton label={texts.settings.title} onPress={() => router.push("/settings")} />
      </View>
      {AsyncResult.isSuccess(result) ? (
        <Profile me={session.me} profile={result.value} />
      ) : (
        AsyncResult.isFailure(result) && (
          <View style={{ alignItems: "flex-start" }}>
            <Text color={colors.quiet}>{texts.common.unreachable}</Text>
            <LinkButton
              label={texts.common.tryAgain}
              onPress={refresh}
              style={{ marginLeft: -8 }}
            />
          </View>
        )
      )}
    </ScrollView>
  )
}

function Profile({ me, profile }: { me: Me; profile: MyProfile }) {
  const texts = useTexts()
  const router = useRouter()
  const { details, photos, age } = profile
  const diamonds = useAtomValue(diamondsAtom)
  const main = photos[0]
  const about = [
    me.name,
    age,
    ...(details.height === null ? [] : [texts.basics.centimeters(details.height)]),
  ]
  return (
    <>
      <View
        style={{
          alignSelf: "center",
          marginTop: 4,
          padding: 6,
          borderWidth: 2,
          borderColor: colors.ring,
          borderRadius: main ? "50%" : 100,
        }}
      >
        {main ? (
          <Image
            source={{ uri: `${SERVER_URL}${main.path}` }}
            accessibilityLabel={texts.photos.main}
            resizeMode="cover"
            style={{ width: 176, height: 224, borderRadius: "50%" }}
          />
        ) : (
          <Portrait size={176} />
        )}
      </View>
      <Text
        look="label"
        color={colors.soft}
        style={{ marginTop: 22, fontSize: 15, textAlign: "center" }}
      >
        {about.join(", ")}
      </Text>
      {details.line !== "" && (
        <Text
          look="step"
          style={{ marginTop: 12, fontSize: 28, lineHeight: 34, textAlign: "center" }}
        >
          {details.line}
        </Text>
      )}
      <View style={{ flex: 1, minHeight: 24 }} />
      <Unseen me={me} profile={profile} />
      <Row title={texts.you.edit} onPress={() => router.push("/edit")} />
      <Row
        title={texts.diamonds.title}
        end={
          AsyncResult.isSuccess(diamonds) && (
            <Text color={colors.soft}>{texts.diamonds.left(diamonds.value.balance)}</Text>
          )
        }
        onPress={() => router.push("/diamonds")}
      />
    </>
  )
}

/** Why others can't see the profile, and what to do about it. Nothing once they can. */
function Unseen({ me, profile }: { me: Me; profile: MyProfile }) {
  const texts = useTexts()
  const router = useRouter()
  const { photos } = profile
  const why =
    me.faceCheck.state !== "passed"
      ? "needsCheck"
      : photos.some(({ state }) => state === "shown" || state === "blurred")
        ? null
        : photos.some(({ state }) => state === "checking")
          ? "photoChecked"
          : "needsPhoto"
  if (why === null) return null
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        marginBottom: 6,
        padding: 16,
        borderRadius: 24,
        backgroundColor: colors.notice,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text look="step" style={{ fontSize: 23, lineHeight: 27 }}>
          {texts.you.unseen}
        </Text>
        <Text look="small" color={colors.soft}>
          {texts.you[why]}
        </Text>
      </View>
      {why === "needsCheck" && (
        <SmallButton label={texts.you.start} onPress={() => router.push("/face-check")} />
      )}
      {why === "needsPhoto" && (
        <SmallButton
          label={texts.you.addPhoto}
          onPress={() => router.push({ pathname: "/edit/[part]", params: { part: "photos" } })}
        />
      )}
    </View>
  )
}
