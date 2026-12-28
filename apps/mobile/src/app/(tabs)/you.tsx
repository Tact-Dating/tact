import { useAtomValue } from "@effect/atom-react"
import type { Me, MyProfile } from "@tact/api"
import { useIsFocused, useRouter } from "expo-router"
import type { ReactNode } from "react"
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { profileAtom } from "../../api.ts"
import { useAwaitCheck } from "../../profile/useAwaitCheck.ts"
import { sessionAtom } from "../../session.ts"
import { useDiamonds } from "../../shop/useDiamonds.ts"
import { useTexts } from "../../texts/useTexts.ts"
import { Clock } from "../../ui/Clock.tsx"
import { Diamond, Pencil, PictureButton, ShareIcon, Shield } from "../../ui/icons.tsx"
import { Breathing, TextBar } from "../../ui/Loading.tsx"
import { Loads } from "../../ui/Loads.tsx"
import { Paper, TornEdge } from "../../ui/Paper.tsx"
import { Nobody } from "../../ui/Person.tsx"
import { PhotoView } from "../../ui/PhotoView.tsx"
import { Scene } from "../../ui/Scene.tsx"
import { useShapes } from "../../ui/shapes.ts"
import { On } from "../../ui/surface.tsx"
import { Text } from "../../ui/Text.tsx"
import { colors, type SurfaceName } from "../../ui/theme.ts"
import { WhileLoading } from "../../ui/WhileLoading.tsx"
import { useKeepFresh } from "../../useKeepFresh.ts"
import { type Loaded, useLoaded } from "../../useLoaded.ts"

/** The photo takes the room that is left, and never less than this part of the phone's height. */
const PHOTO = 0.34

/** The own profile. */
export default function You() {
  const texts = useTexts()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const focused = useIsFocused()
  const window = useWindowDimensions()
  const session = useAtomValue(sessionAtom)
  const loaded = useLoaded(profileAtom)
  // A photo can be through its check by now.
  useKeepFresh(profileAtom)
  useAwaitCheck(loaded.value)
  if (session === null) return null
  const photo = loaded.value?.photos[0]
  return (
    <On surface="pine">
      {focused && <Clock color="light" />}
      <ScrollView
        alwaysBounceVertical={false}
        style={{ backgroundColor: colors.pine }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View
          style={{
            flexGrow: 1,
            minHeight: Math.round(window.height * PHOTO),
            overflow: "hidden",
          }}
        >
          {photo ? (
            <PhotoView photo={photo} faceFirst label={texts.photos.main} />
          ) : (
            <>
              <Scene name="river" />
              <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
                <Breathing
                  still={loaded.value !== undefined}
                  style={{ width: "74%", height: "80%" }}
                >
                  <Nobody color="rgba(251,246,234,0.72)" />
                </Breathing>
              </View>
            </>
          )}
          <TornEdge style={{ bottom: -3 }} />
        </View>
        <View
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            paddingTop: 16,
            paddingHorizontal: 24,
            paddingBottom: 26,
          }}
        >
          {loaded.failed ? (
            <WhileLoading loaded={loaded} />
          ) : (
            <Profile me={session.me} loaded={loaded} />
          )}
        </View>
        <View style={{ position: "absolute", top: insets.top + 8, right: 16 }}>
          <PictureButton
            icon="cog"
            label={texts.settings.title}
            onPress={() => router.push("/settings")}
          />
        </View>
      </ScrollView>
    </On>
  )
}

/** What can be pressed is there from the start. */
function Profile({ me, loaded }: { me: Me; loaded: Loaded<MyProfile> }) {
  const texts = useTexts()
  const router = useRouter()
  const { details } = loaded.value ?? {}
  const { balance, canBuy, hasSome } = useDiamonds()
  return (
    <>
      <Loads
        loaded={loaded}
        shapes={
          <View style={{ gap: 12, paddingVertical: 4 }}>
            <TextBar width="94%" height={22} />
            <TextBar width="66%" height={22} after={150} />
          </View>
        }
      >
        {({ details }) =>
          details.line !== "" && (
            <Text look="step" style={{ fontSize: 28, lineHeight: 32 }}>
              {details.line}
            </Text>
          )
        }
      </Loads>
      <View style={{ gap: 14, marginTop: details?.line === "" ? 0 : 18 }}>
        <Standing me={me} profile={loaded.value} />
        <TornRow
          surface="butter"
          seed={2}
          tilt={-0.6}
          icon={<Pencil />}
          title={texts.you.edit}
          text={
            details === undefined
              ? undefined
              : details.hereFor === null
                ? texts.edit.photos
                : texts.you.hereFor[details.hereFor]
          }
          onPress={() => router.push("/edit")}
        />
        <TornRow
          surface="paper"
          seed={11}
          tilt={0.5}
          icon={<ShareIcon />}
          title={texts.invite.row}
          text={texts.invite.rowText}
          onPress={() => router.push("/invite")}
        />
        {balance !== null && (canBuy || hasSome) && (
          <TornRow
            surface="sky"
            seed={8}
            tilt={-0.4}
            icon={<Diamond />}
            title={texts.diamonds.pack(balance)}
            text={texts.diamonds.forNote}
            {...(canBuy && { onPress: () => router.push("/diamonds") })}
          />
        )}
      </View>
    </>
  )
}

/** Something to know, but not to press, so it has no paper of its own. */
const Info = ({ icon, text }: { icon: ReactNode; text: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
    {icon}
    <Text style={{ flex: 1, fontSize: 15, lineHeight: 20 }}>{text}</Text>
  </View>
)

/**
 * One of the pieces of paper that open something. What isn't known yet shows as a bar.
 * Without `onPress` it only says something.
 */
function TornRow({
  surface,
  seed,
  tilt,
  icon,
  title,
  text,
  onPress,
}: {
  surface: SurfaceName
  seed: number
  tilt: number
  icon: ReactNode
  title: string | undefined
  text: string | undefined
  onPress?: () => void
}) {
  const titleWaits = useShapes(title === undefined)
  const textWaits = useShapes(text === undefined)
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      <Paper
        surface={surface}
        seed={seed}
        tilt={tilt}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          paddingVertical: 12,
          paddingHorizontal: 18,
        }}
      >
        {icon}
        <View style={{ flex: 1 }}>
          {title === undefined || titleWaits ? (
            <View style={{ height: 26, justifyContent: "center" }}>
              <TextBar width={110} height={16} />
            </View>
          ) : (
            <Text look="heading">{title}</Text>
          )}
          {text === undefined || textWaits ? (
            <View style={{ height: 22, justifyContent: "center" }}>
              <TextBar width={150} height={12} />
            </View>
          ) : (
            <Text style={{ fontSize: 15, lineHeight: 20, marginTop: 2 }}>{text}</Text>
          )}
        </View>
      </Paper>
    </Pressable>
  )
}

/** Until the photos are known, someone who passed the check counts as seen. */
const isSeen = (me: Me, profile: MyProfile | undefined) =>
  me.faceCheck.state === "passed" &&
  profile?.photos.some(({ state }) => state === "shown" || state === "blurred") !== false

/** Why others can't see the profile, and what to do about it. Nothing when they can. */
function Standing({ me, profile }: { me: Me; profile: MyProfile | undefined }) {
  const texts = useTexts()
  const router = useRouter()
  const paper = { surface: "paper", seed: 5, tilt: 0.5 } as const
  if (me.faceCheck.state !== "passed") {
    return (
      <TornRow
        {...paper}
        icon={<Shield size={28} />}
        title={texts.you.unseen}
        text={texts.you.needsCheck}
        onPress={() => router.push("/face-check")}
      />
    )
  }
  if (isSeen(me, profile)) return null
  return profile?.photos.some(({ state }) => state === "checking") ? (
    <Info icon={<Shield size={24} />} text={`${texts.you.unseen}. ${texts.you.photoChecked}.`} />
  ) : (
    <TornRow
      {...paper}
      icon={<Shield size={28} />}
      title={texts.you.unseen}
      text={texts.you.needsPhoto}
      onPress={() => router.push({ pathname: "/edit/[part]", params: { part: "photos" } })}
    />
  )
}
