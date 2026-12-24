import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { type Caption, MAX_PHOTOS, type Photo, PhotoId, type Video } from "@tact/api"
import * as Crypto from "expo-crypto"
import { Image } from "expo-image"
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import { allSaved, notSavedAtom, useAhead } from "../ahead.ts"
import { PROFILE_KEY, profileAhead, profileAtom, TactApi } from "../api.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { LinkButton, MainButton, SecondButton } from "../ui/Button.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Plus } from "../ui/icons.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { ChangeCaptions } from "../video/ChangeCaptions.tsx"
import { MakeVideo } from "../video/MakeVideo.tsx"
import { forgetFile } from "../video/sendVideo.ts"
import { VideoRow } from "../video/VideoRow.tsx"
import { pickPhotos, shrink, uploadPhoto } from "./addPhoto.ts"
import { PhotoGrid } from "./PhotoGrid.tsx"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"

const DecidePhoto: ComponentType<{ id: PhotoId }> | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/DecidePhoto.tsx").DecidePhoto
    : null

/** Others can't see it, so it doesn't count as one. */
const isRefused = ({ state }: Photo) => state === "refused" || state === "asked"

/** On its way to the server, shown from the phone meanwhile. */
type Pending = {
  readonly id: PhotoId
  readonly uri: string
  /** How much of it is sent, from 0 to 1. Null before its turn. */
  readonly sent: number | null
}

const CHANGES = { mode: "promiseExit" } as const

/** Photos are saved as soon as they are picked, so there is nothing to save at the end. */
export function PhotosStep({
  profile: { details, photos, video },
  progress,
  onBack,
  onDone,
  below,
}: StepProps & { below?: ReactNode }) {
  const texts = useTexts()
  const token = useAtomValue(tokenAtom)
  const refresh = useAtomRefresh(profileAtom)
  const [sending, setSending] = useState<ReadonlyArray<Pending>>([])
  const [opened, setOpened] = useState<PhotoId | null>(null)
  const [filming, setFilming] = useState(false)
  const [askingVideo, setAskingVideo] = useState(false)
  const [captioning, setCaptioning] = useState(false)
  const adding = useAsk()
  const going = useAsk()
  const change = usePhotoChanges()
  const tell = useAtomSet(notSavedAtom)
  // Someone can go on to the next step while the other photos are on their way.
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
    }
  }, [])

  // Until the profile is loaded again, a photo is in both lists.
  const pending = sending.filter(({ id }) => !photos.some((photo) => photo.id === id))
  const refusedAt = photos.findIndex(({ state }) => state === "refused")
  const refused = photos[refusedAt] ?? (video?.state === "refused" ? video : undefined)

  const add = () =>
    adding.ask(async () => {
      const assets = await pickPhotos(MAX_PHOTOS - photos.length)
      const chosen = assets.map((asset) => ({ asset, id: PhotoId.make(Crypto.randomUUID()) }))
      setSending(chosen.map(({ asset, id }) => ({ id, uri: asset.uri, sent: null })))
      // A photo that was just removed has to make room first.
      await allSaved()
      let problem: string | null = null
      for (const { asset, id } of chosen) {
        const onSent = (sent: number) =>
          setSending((all) => all.map((each) => (each.id === id ? { ...each, sent } : each)))
        onSent(0)
        const jpeg = await shrink(asset).catch(() => null)
        const refusal =
          jpeg === null
            ? "unreadable"
            : await uploadPhoto(id, jpeg, token, onSent).catch(() => "unreachable" as const)
        if (jpeg !== null) forgetFile(jpeg)
        if (refusal === null) {
          refresh()
          continue
        }
        problem =
          refusal === "unreachable" ? texts.problems.unreachable : texts.photos.problems[refusal]
        setSending((all) => all.filter((each) => each.id !== id))
      }
      if (problem !== null && !isHere.current) tell(problem)
      return problem
    })

  const cellAt = (at: number, over: number) => {
    const photo = photos[at]
    const local = sending.find(({ id }) => id === photo?.id)?.uri
    return (
      photo && (
        <PhotoCell photo={photo} local={local} at={over} onPress={() => setOpened(photo.id)} />
      )
    )
  }
  const emptyAt = (at: number) => {
    const sent = pending[at - photos.length]
    if (sent) return <PendingCell {...sent} />
    return <EmptyCell disabled={adding.waiting} onPress={add} />
  }
  const shown = photos.find(({ id }) => id === opened)

  return (
    <StepScreen
      title={texts.photos.title}
      progress={progress}
      onBack={onBack}
      disabled={
        // The others go on being sent while someone is at the next step.
        (progress === undefined && adding.waiting) ||
        (progress !== undefined && photos.every(isRefused))
      }
      action={progress ? undefined : texts.basics.done}
      waiting={going.waiting}
      problem={going.problem ?? adding.problem}
      onAction={() => going.ask(() => onDone({}))}
      above={
        <Text look="small" color={colors.quiet}>
          {texts.photos.note}
        </Text>
      }
      below={below}
    >
      <PhotoGrid
        ids={photos.map(({ id }) => id)}
        photo={cellAt}
        empty={emptyAt}
        onOrder={change.order}
      />
      <VideoRow
        video={video}
        onPress={() => (video === null ? setFilming(true) : setAskingVideo(true))}
      />
      {refused && (
        <View
          style={{
            gap: 8,
            marginTop: 18,
            padding: 20,
            borderRadius: 24,
            backgroundColor: colors.notice,
          }}
        >
          <Text look="step" style={{ fontSize: 24, lineHeight: 28 }}>
            {refusedAt === -1 ? texts.video.refusedTitle : texts.photos.refusedTitle(refusedAt + 1)}
          </Text>
          <Text color={colors.soft} style={{ marginBottom: 10 }}>
            {texts.photos.refusedText}
          </Text>
          <SecondButton
            label={texts.photos.askPerson}
            onPress={() => change.askPerson(refused.id)}
          />
          <MainButton label={texts.photos.remove} onPress={() => change.remove(refused.id)} />
        </View>
      )}
      {video && askingVideo && (
        <VideoSheet
          id={video.id}
          onAgain={() => {
            setAskingVideo(false)
            setFilming(true)
          }}
          onCaptions={() => {
            setAskingVideo(false)
            setCaptioning(true)
          }}
          onClose={() => setAskingVideo(false)}
        />
      )}
      {video && captioning && (
        <ChangeCaptions
          video={video}
          onSave={(captions) => change.caption(video.id, captions)}
          onClose={() => setCaptioning(false)}
        />
      )}
      {filming && <MakeVideo spoken={details.languages} onClose={() => setFilming(false)} />}
      {shown && <PhotoSheet photo={shown} photos={photos} onClose={() => setOpened(null)} />}
    </StepScreen>
  )
}

const usePhotoChanges = () => {
  const change = useAhead(profileAhead)
  const remove = useAtomSet(TactApi.mutation("RemovePhoto"), CHANGES)
  const makeMain = useAtomSet(TactApi.mutation("MakeMainPhoto"), CHANGES)
  const askPerson = useAtomSet(TactApi.mutation("AskAboutPhoto"), CHANGES)
  const order = useAtomSet(TactApi.mutation("OrderPhotos"), CHANGES)
  const caption = useAtomSet(TactApi.mutation("CaptionVideo"), CHANGES)
  const what = (id: PhotoId) => ({ payload: { id }, reactivityKeys: [PROFILE_KEY] })
  return {
    remove: (id: PhotoId) =>
      change(
        ({ photos, video, ...rest }) => ({
          ...rest,
          photos: photos.filter((photo) => photo.id !== id),
          video: video?.id === id ? null : video,
        }),
        () => remove(what(id)),
      ),
    makeMain: (id: PhotoId) =>
      change(
        (profile) => ({
          ...profile,
          photos: [
            ...profile.photos.filter((photo) => photo.id === id),
            ...profile.photos.filter((photo) => photo.id !== id),
          ],
        }),
        () => makeMain(what(id)),
      ),
    order: (ids: ReadonlyArray<PhotoId>) =>
      change(
        (profile) => ({
          ...profile,
          photos: [
            ...ids.flatMap((id) => profile.photos.filter((photo) => photo.id === id)),
            ...profile.photos.filter((photo) => !ids.includes(photo.id)),
          ],
        }),
        () => order({ payload: { ids }, reactivityKeys: [PROFILE_KEY] }),
      ),
    caption: (id: PhotoId, captions: ReadonlyArray<Caption>) =>
      change(
        ({ video, ...rest }) => ({
          ...rest,
          video: video?.id === id ? { ...video, captions } : video,
        }),
        () => caption({ payload: { id, captions }, reactivityKeys: [PROFILE_KEY] }),
      ),
    askPerson: (id: PhotoId) => {
      const asked = <P extends Photo | Video>(each: P): P =>
        each.id === id ? { ...each, state: "asked" } : each
      change(
        ({ photos, video, ...rest }) => ({
          ...rest,
          photos: photos.map(asked),
          video: video && asked(video),
        }),
        () => askPerson(what(id)),
      )
    },
  }
}

function PhotoSheet({
  photo,
  photos,
  onClose,
}: {
  photo: Photo
  photos: ReadonlyArray<Photo>
  onClose: () => void
}) {
  const texts = useTexts()
  const { makeMain, remove } = usePhotoChanges()
  const isMain = photo.id === photos[0]?.id
  return (
    <BottomSheet close={texts.photos.keep} onClose={onClose}>
      {!isMain && !isRefused(photo) && (
        <MainButton
          label={texts.photos.makeMain}
          onPress={() => {
            makeMain(photo.id)
            onClose()
          }}
        />
      )}
      <SecondButton
        label={texts.photos.remove}
        onPress={() => {
          remove(photo.id)
          onClose()
        }}
      />
      {DecidePhoto && <DecidePhoto id={photo.id} />}
      <LinkButton label={texts.photos.keep} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

function VideoSheet({
  id,
  onAgain,
  onCaptions,
  onClose,
}: {
  id: PhotoId
  onAgain: () => void
  onCaptions: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { remove } = usePhotoChanges()
  return (
    <BottomSheet close={texts.video.keep} onClose={onClose}>
      <MainButton label={texts.video.captions.edit} onPress={onCaptions} />
      <SecondButton label={texts.video.again} onPress={onAgain} />
      <SecondButton
        label={texts.photos.remove}
        onPress={() => {
          remove(id)
          onClose()
        }}
      />
      {DecidePhoto && <DecidePhoto id={id} />}
      <LinkButton label={texts.video.keep} onPress={onClose} style={{ alignSelf: "center" }} />
    </BottomSheet>
  )
}

const cell = {
  flex: 1,
  borderRadius: 18,
  overflow: "hidden",
  backgroundColor: colors.field,
} as const

function PhotoCell({
  photo,
  local,
  at,
  onPress,
}: {
  photo: Photo
  /** Where it is on this phone, when it was just added. */
  local: string | undefined
  at: number
  onPress: () => void
}) {
  const texts = useTexts()
  const { state } = photo
  const label = state !== "shown" ? texts.photos[state] : at === 0 ? texts.photos.main : null
  const bad = state === "refused"
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[texts.photos.one(at + 1), label].filter(Boolean).join(", ")}
      onPress={onPress}
      style={cell}
    >
      <PhotoView
        photo={photo}
        local={local}
        hidden={isRefused(photo) || state === "blurred"}
        blurring={14}
        style={{ opacity: state === "shown" ? 1 : 0.6 }}
      />
      {label !== null && (
        <View
          style={{
            position: "absolute",
            left: 6,
            bottom: 6,
            // On the small photos it is as wide as the photo, so longer words fit.
            ...(at > 0 && { right: 6, alignItems: "center" }),
            paddingVertical: 4,
            paddingHorizontal: at > 0 ? 4 : 11,
            borderRadius: 14,
            backgroundColor: bad ? colors.rose : colors.label,
          }}
        >
          <Text
            look="label"
            color={bad ? colors.onWhite : colors.text}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{ fontSize: 12.5, lineHeight: 18 }}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  )
}

/** On its way. The line round it is as long as what is sent already. */
function PendingCell({ uri, sent }: Pending) {
  return (
    <View style={cell}>
      <Image
        source={{ uri }}
        contentFit="cover"
        style={[StyleSheet.absoluteFill, { opacity: sent === null ? 0.5 : 1 }]}
      />
      {sent !== null && <EdgeLine radius={18} done={sent} />}
    </View>
  )
}

function EmptyCell({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const texts = useTexts()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={texts.photos.add}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        cell,
        {
          borderWidth: 1,
          borderColor: colors.choiceLine,
          alignItems: "center",
          justifyContent: "center",
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <Plus />
    </Pressable>
  )
}
