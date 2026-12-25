import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { type Caption, MAX_PHOTOS, type Photo, PhotoId, type Video } from "@tact/api"
import * as Crypto from "expo-crypto"
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, { FadeIn } from "react-native-reanimated"
import { allSaved, notSavedAtom, useAhead } from "../ahead.ts"
import { profileAhead, profileAtom, TactApi } from "../api.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { tryAgain } from "../tryAgain.ts"
import { MainButton, SecondButton, SmallButton } from "../ui/Button.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Plus, Shield } from "../ui/icons.tsx"
import { type Gap, Missing, Shake, useMissing } from "../ui/Missing.tsx"
import { Frame, Paper } from "../ui/Paper.tsx"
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

/** Added here, and shown from the phone while it is on its way to the server. */
type Added = {
  readonly id: PhotoId
  readonly uri: string
  /** How much of it is sent, from 0 to 1. Null before its turn. */
  readonly sent: number | null
}

/** So nothing about a photo changes from one moment to the next. */
const GENTLY = { transitionProperty: "opacity", transitionDuration: 280 } as const

const NOTHING = {}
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
  const [added, setAdded] = useState<ReadonlyArray<Added>>([])
  const [opened, setOpened] = useState<PhotoId | null>(null)
  const [filming, setFilming] = useState(false)
  const [askingVideo, setAskingVideo] = useState(false)
  const [captioning, setCaptioning] = useState(false)
  const adding = useAsk()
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

  // They stay in this list after that, so that they are still shown from the phone.
  const pending = added.filter(({ id }) => !photos.some((photo) => photo.id === id))
  const refusedAt = photos.findIndex(({ state }) => state === "refused")
  const refused = photos[refusedAt] ?? (video?.state === "refused" ? video : undefined)

  const { missing } = texts
  const { isReady, gapOf } = useMissing({
    photo: !photos.every(isRefused)
      ? null
      : pending.length > 0
        ? missing.photoComing
        : photos.length > 0
          ? missing.photoHidden
          : video !== null
            ? missing.photoToo
            : missing.photo,
  })
  const gap = gapOf("photo")

  const forgetAdded = (id: PhotoId) => setAdded((all) => all.filter((each) => each.id !== id))
  const remove = (id: PhotoId) => {
    forgetAdded(id)
    change.remove(id)
  }

  const add = () =>
    adding.ask(async () => {
      const assets = await pickPhotos(MAX_PHOTOS - photos.length)
      const chosen = assets.map((asset) => ({ asset, id: PhotoId.make(Crypto.randomUUID()) }))
      setAdded((all) => [
        ...all,
        ...chosen.map(({ asset, id }) => ({ id, uri: asset.uri, sent: null })),
      ])
      // A photo that was just removed has to make room first.
      await allSaved()
      let problem: string | null = null
      for (const { asset, id } of chosen) {
        const onSent = (sent: number) =>
          setAdded((all) => all.map((each) => (each.id === id ? { ...each, sent } : each)))
        onSent(0)
        const jpeg = await shrink(asset).catch(() => null)
        const refusal =
          jpeg === null
            ? "unreadable"
            : await tryAgain(() => uploadPhoto(id, jpeg, token, onSent)).catch(
                () => "unreachable" as const,
              )
        if (jpeg !== null) forgetFile(jpeg)
        // Without an answer it can be there all the same.
        if (refusal === null || refusal === "unreachable") refresh()
        if (refusal === null) continue
        problem =
          refusal === "unreachable" ? texts.problems.unreachable : texts.photos.problems[refusal]
        forgetAdded(id)
      }
      if (problem !== null && !isHere.current) tell(problem)
      return problem
    })

  const cellAt = (at: number, over: number) => {
    const photo = photos[at]
    const { uri, sent } =
      (photo ? added.find(({ id }) => id === photo.id) : pending[at - photos.length]) ?? {}
    return (
      <PhotoCell
        photo={photo ?? null}
        local={uri}
        sent={photo ? undefined : sent}
        at={over}
        onPress={() => photo && setOpened(photo.id)}
      />
    )
  }
  const emptyAt = (at: number) => (
    <EmptyCell
      at={at}
      // The first one is where the next photo goes.
      gap={at === photos.length + pending.length ? gap : null}
      disabled={adding.waiting}
      onPress={add}
    />
  )
  const shown = photos.find(({ id }) => id === opened)

  return (
    <StepScreen
      title={texts.photos.title}
      progress={progress}
      onBack={onBack}
      onDone={onDone}
      change={NOTHING}
      isReady={isReady}
      problem={adding.problem}
      above={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Shield color={colors.butter} size={28} />
          <Text color="soft" style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
            {texts.photos.note}
          </Text>
        </View>
      }
      below={below}
    >
      <Missing still gap={gap}>
        <PhotoGrid
          ids={[...photos, ...pending].map(({ id }) => id)}
          still={pending.length}
          photo={cellAt}
          empty={emptyAt}
          onOrder={change.order}
        />
      </Missing>
      <VideoRow
        video={video}
        onPress={() => (video === null ? setFilming(true) : setAskingVideo(true))}
      />
      {refused && (
        <Paper surface="butter" seed={12} tilt={-0.5} style={{ marginTop: 18, padding: 20 }}>
          <Text look="heading">
            {refusedAt === -1 ? texts.video.refusedTitle : texts.photos.refusedTitle(refusedAt + 1)}
          </Text>
          <Text style={{ fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 14 }}>
            {texts.photos.refusedText}
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <SmallButton
              main={false}
              label={texts.photos.askPerson}
              onPress={() => change.askPerson(refused.id)}
              style={{ flex: 1 }}
            />
            <SmallButton
              label={texts.photos.remove}
              onPress={() => remove(refused.id)}
              style={{ flex: 1 }}
            />
          </View>
        </Paper>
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
      {shown && (
        <PhotoSheet
          photo={shown}
          photos={photos}
          onRemove={() => remove(shown.id)}
          onClose={() => setOpened(null)}
        />
      )}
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
  const what = (id: PhotoId) => ({ payload: { id } })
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
        () => order({ payload: { ids } }),
      ),
    caption: (id: PhotoId, captions: ReadonlyArray<Caption>) =>
      change(
        ({ video, ...rest }) => ({
          ...rest,
          video: video?.id === id ? { ...video, captions } : video,
        }),
        () => caption({ payload: { id, captions } }),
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
  onRemove,
  onClose,
}: {
  photo: Photo
  photos: ReadonlyArray<Photo>
  onRemove: () => void
  onClose: () => void
}) {
  const texts = useTexts()
  const { makeMain } = usePhotoChanges()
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
          onRemove()
          onClose()
        }}
      />
      {DecidePhoto && <DecidePhoto id={photo.id} />}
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
    </BottomSheet>
  )
}

/** Each place has its own, like photos that someone laid on a table. */
const TILTS = [-2, 2.5, -1.5] as const

const PhotoFrame = ({ at, children }: { at: number; children: ReactNode }) => (
  <Frame seed={at * 5 + 3} tilt={TILTS[at] ?? 0} style={{ flex: 1 }}>
    {children}
  </Frame>
)

/** A photo, also while it is on its way. It is the same view then, so nothing flashes. */
function PhotoCell({
  photo,
  local,
  sent,
  at,
  onPress,
}: {
  /** Null until the server has it. */
  photo: Photo | null
  /** Where it is on this phone, when it was just added. */
  local: string | undefined
  /** How much of it is sent, while it is on its way. Null before its turn. */
  sent: number | null | undefined
  at: number
  onPress: () => void
}) {
  const texts = useTexts()
  const state = photo?.state ?? "shown"
  const label =
    photo === null
      ? null
      : state !== "shown"
        ? texts.photos[state]
        : at === 0
          ? texts.photos.main
          : null
  const covered = state !== "shown" && state !== "blurred"
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[texts.photos.one(at + 1), label].filter(Boolean).join(", ")}
      accessibilityState={{ busy: photo === null }}
      disabled={photo === null}
      onPress={onPress}
      style={{ flex: 1 }}
    >
      <PhotoFrame at={at}>
        <Animated.View
          style={[StyleSheet.absoluteFill, GENTLY, { opacity: sent === null ? 0.5 : 1 }]}
        >
          <PhotoView
            photo={photo}
            local={local}
            hidden={(photo !== null && isRefused(photo)) || state === "blurred"}
            blurring={14}
          />
        </Animated.View>
        {local !== undefined && <SentLine sent={sent} />}
        {covered && (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(20,58,54,0.45)" }]} />
        )}
        {label !== null && (
          <Animated.View
            {...(local !== undefined && { entering: FadeIn.duration(280) })}
            style={{
              position: "absolute",
              left: 5,
              bottom: 7,
              // On the small photos it can be as wide as the photo, so longer words fit.
              maxWidth: "92%",
              paddingVertical: 3,
              paddingHorizontal: 9,
              borderRadius: 10,
              backgroundColor: colors.paper,
            }}
          >
            <Text
              look="label"
              color={colors.ink}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontSize: 13, lineHeight: 18 }}
            >
              {label}
            </Text>
          </Animated.View>
        )}
      </PhotoFrame>
    </Pressable>
  )
}

/** As long as what is sent already. It fades away when all of it is there. */
const SentLine = ({ sent }: { sent: number | null | undefined }) => (
  <Animated.View
    style={[
      StyleSheet.absoluteFill,
      GENTLY,
      { pointerEvents: "none", opacity: sent == null ? 0 : 1 },
    ]}
  >
    <EdgeLine
      radius={0}
      thickness={5}
      color={colors.butter}
      done={sent === undefined ? 1 : (sent ?? 0)}
    />
  </Animated.View>
)

function EmptyCell({
  at,
  gap,
  disabled,
  onPress,
}: {
  at: number
  /** What is said about it, if it is the one to fill. */
  gap: Gap | null
  disabled: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  const cell = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={texts.photos.add}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}
    >
      <PhotoFrame at={at}>
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.mint,
          }}
        >
          <Plus />
        </View>
      </PhotoFrame>
    </Pressable>
  )
  return gap === null ? (
    cell
  ) : (
    <Shake gap={gap} style={{ flex: 1 }}>
      {cell}
    </Shake>
  )
}
