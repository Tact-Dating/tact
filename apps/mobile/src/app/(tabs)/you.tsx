import { useAtomValue } from "@effect/atom-react"
import type { Me, MyProfile } from "@tact/api"
import { useRouter } from "expo-router"
import { ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { diamondsAtom, profileAtom } from "../../api.ts"
import { sessionAtom } from "../../session.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { SmallButton } from "../../ui/Button.tsx"
import { CogButton } from "../../ui/icons.tsx"
import { TextBar } from "../../ui/Loading.tsx"
import { OvalPhoto } from "../../ui/OvalPhoto.tsx"
import { Row } from "../../ui/Row.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors } from "../../ui/theme.ts"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { type Loaded, useLoaded } from "../../useLoaded.ts"
import { useOnReturn } from "../../useOnReturn.ts"

/** The own profile. */
export default function You() {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const session = useAtomValue(sessionAtom)
  const loaded = useLoaded(profileAtom)
  // A photo can be through its check by now.
  useOnReturn(loaded.again)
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
      {loaded.failed ? (
        <WhileLoading loaded={loaded} />
      ) : (
        <Profile me={session.me} loaded={loaded} />
      )}
    </ScrollView>
  )
}

/** The name is known already, and so is everything that can be pressed. */
function Profile({ me, loaded }: { me: Me; loaded: Loaded<MyProfile> }) {
  const texts = useTexts()
  const router = useRouter()
  const profile = loaded.value
  const { details, photos, age } = profile ?? {}
  const { value: diamonds, failed } = useLoaded(diamondsAtom)
  const about = [
    me.name,
    ...(age === undefined ? [] : [age]),
    ...(details?.height == null ? [] : [texts.basics.centimeters(details.height)]),
  ]
  return (
    <>
      <OvalPhoto photo={photos?.[0]} loading={profile === undefined} label={texts.photos.main} />
      <Text
        look="label"
        color={colors.soft}
        style={{ marginTop: 22, fontSize: 15, textAlign: "center" }}
      >
        {about.join(", ")}
      </Text>
      {details === undefined && (
        <View style={{ marginTop: 12 }}>
          <WhileLoading loaded={loaded}>
            <View style={{ alignItems: "center", gap: 14, paddingVertical: 8 }}>
              <TextBar width={250} height={18} />
              <TextBar width={170} height={18} after={150} />
            </View>
          </WhileLoading>
        </View>
      )}
      {details !== undefined && details.line !== "" && (
        <Text
          look="step"
          style={{ marginTop: 12, fontSize: 28, lineHeight: 34, textAlign: "center" }}
        >
          {details.line}
        </Text>
      )}
      <View style={{ flex: 1, minHeight: 24 }} />
      {profile !== undefined && <Unseen me={me} profile={profile} />}
      <Row title={texts.you.edit} onPress={() => router.push("/edit")} />
      <Row
        title={texts.diamonds.title}
        end={
          diamonds !== undefined ? (
            <Text color={colors.soft}>{texts.diamonds.left(diamonds.balance)}</Text>
          ) : (
            !failed && <TextBar width={64} />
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
