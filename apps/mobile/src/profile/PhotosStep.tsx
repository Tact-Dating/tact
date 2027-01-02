import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { type Caption, MAX_PHOTOS, type Photo, PhotoId } from "@tact/api"
import * as Crypto from "expo-crypto"
import type { ImagePickerAsset } from "expo-image-picker"
import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, { FadeIn } from "react-native-reanimated"
import { profileAtom } from "../api.ts"
import { unmatchedAtom } from "../compare/atoms.ts"
import { Comparing } from "../compare/Comparing.tsx"
import { Mark } from "../compare/Mark.tsx"
import { Note } from "../compare/Note.tsx"
import { notice } from "../errors/notice.ts"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { notSavedAtom, useAllSaved, useSendBehind } from "../offline/outbox.ts"
import { useAway } from "../offline/useReach.ts"
import { tokenAtom } from "../session.ts"
import { useTexts } from "../texts/useTexts.ts"
import { tryAgain } from "../tryAgain.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { EdgeLine } from "../ui/EdgeLine.tsx"
import { Plus, Shield } from "../ui/icons.tsx"
import { type Gap, Missing, Shake, useMissing } from "../ui/Missing.tsx"
import { PhotoView } from "../ui/PhotoView.tsx"
import { BottomSheet } from "../ui/Sheet.tsx"
import { Text } from "../ui/Text.tsx"
import { colors } from "../ui/theme.ts"
import { useAsk } from "../useAsk.ts"
import { ChangeCaptions } from "../video/ChangeCaptions.tsx"
import { MakeVideo } from "../video/MakeVideo.tsx"
import { forgetFile } from "../video/sendVideo.ts"
import { VideoRow } from "../video/VideoRow.tsx"
import { AppealPhotoSheet } from "./AppealPhotoSheet.tsx"
import { shrink, uploadPhoto } from "./addPhoto.ts"
import { CheckLines, GENTLY, useCheck } from "./CheckedPhoto.tsx"
import { PhotoFrame } from "./PhotoFrame.tsx"
import { PhotoGrid } from "./PhotoGrid.tsx"
import { StepScreen } from "./StepScreen.tsx"
import type { StepProps } from "./steps.ts"
import { useAwaitCheck } from "./useAwaitCheck.ts"
import { usePickPhotos } from "./usePickPhotos.ts"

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

const NOTHING = {}

/** Photos are saved as soon as they are picked, so there is nothing to save at the end. */
export function PhotosStep({
  profile,
  progress,
  onBack,
  onDone,
  below,
}: StepProps & { below?: ReactNode }) {
  const { details, photos, video } = profile
  const texts = useTexts()
  const token = useAtomValue(tokenAtom)
  const refresh = useAtomRefresh(profileAtom)
  const [added, setAdded] = useState<ReadonlyArray<Added>>([])
  const [opened, setOpened] = useState<PhotoId | null>(null)
  const [appealing, setAppealing] = useState<PhotoId | null>(null)
  const [filming, setFilming] = useState(false)
  const [askingVideo, setAskingVideo] = useState(false)
  const [captioning, setCaptioning] = useState(false)
  const adding = useAsk()
  const unmatched = useAtomValue(unmatchedAtom)
  const { pick, getting } = usePickPhotos()
  const away = useAway()
  const { note: needs } = useNeedsInternet()
  const change = usePhotoChanges()
  useAwaitCheck(profile)
  const allSaved = useAllSaved()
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
      : pending.length > 0 || getting !== "no"
        ? away === null
          ? missing.photoComing
          : texts.offline.needs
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

  // Outside of `adding`, so that the slot can be pressed again while the phone gets the photo.
  const add = async (instead?: PhotoId) => {
    adding.forget()
    const assets = await pick(instead === undefined ? MAX_PHOTOS - photos.length : 1).catch(
      (error: unknown) => {
        notice("The phone handed over no photo", error)
        return "failed" as const
      },
    )
    if (assets === "failed") return adding.ask(async () => texts.photos.problems.notHandedOver)
    if (assets !== null && assets.length > 0) await send(assets, instead)
  }

  const send = (assets: ReadonlyArray<ImagePickerAsset>, instead?: PhotoId) =>
    adding.ask(async () => {
      // The old one stays until the new one is there, if there is room for both.
      const hasRoom = photos.length < MAX_PHOTOS
      if (instead !== undefined && !hasRoom) remove(instead)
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
      if (instead !== undefined && hasRoom && problem === null) remove(instead)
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
        matches={
          photo === undefined || progress !== undefined
            ? null
            : profile.matches?.photos.includes(photo.id)
              ? true
              : unmatched.some(({ id }) => id === photo.id)
                ? false
                : null
        }
        onPress={() => photo && setOpened(photo.id)}
      />
    )
  }
  const emptyAt = (at: number) => (
    <EmptyCell
      at={at}
      // The first one is where the next photo goes.
      gap={at === photos.length + pending.length ? gap : null}
      getting={at === photos.length + pending.length ? getting : "no"}
      disabled={adding.waiting || away !== null}
      onPress={() => void add()}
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
      {/* In sign-up it stands over the button. */}
      {needs && progress === undefined && <View style={{ marginTop: 18 }}>{needs}</View>}
      <VideoRow
        video={video}
        disabled={video === null && away !== null}
        onPress={() => (video === null ? setFilming(true) : setAskingVideo(true))}
      />
      {refused && (
        <Note
          title={
            refusedAt === -1 ? texts.video.refusedTitle : texts.photos.refusedTitle(refusedAt + 1)
          }
          text={
            refused.afterNo === undefined
              ? texts.photos.refusedText
              : refused.afterNo === "appeal"
                ? texts.photos.saidNo
                : texts.photos.final
          }
          {...(refused.afterNo === undefined
            ? {
                first: {
                  label: texts.photos.askPerson,
                  onPress: () => change.askPerson(refused.id),
                },
              }
            : refused.afterNo === "appeal" && {
                first: {
                  label: texts.photos.appeal.open,
                  onPress: () => setAppealing(refused.id),
                },
              })}
          second={{ label: texts.photos.remove, onPress: () => remove(refused.id) }}
        />
      )}
      {progress === undefined && refused === undefined && pending.length === 0 && (
        <Comparing
          profile={profile}
          getting={getting !== "no"}
          onAnother={(id) => {
            if (getting === "no" && !adding.waiting) void add(id)
          }}
        />
      )}
      {appealing !== null && refused?.id === appealing && (
        <AppealPhotoSheet
          onSend={(note) => {
            change.appeal(appealing, note)
            setAppealing(null)
          }}
          onClose={() => setAppealing(null)}
        />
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
  const send = useSendBehind()
  return {
    remove: (id: PhotoId) => void send({ _tag: "RemovePhoto", id }),
    makeMain: (id: PhotoId) => void send({ _tag: "MakeMainPhoto", id }),
    order: (ids: ReadonlyArray<PhotoId>) => void send({ _tag: "OrderPhotos", ids }),
    caption: async (id: PhotoId, captions: ReadonlyArray<Caption>) =>
      (await send({ _tag: "CaptionVideo", id, captions }))._tag !== "Refused",
    askPerson: (id: PhotoId) => void send({ _tag: "AskAboutPhoto", id }),
    appeal: (id: PhotoId, note: string) => void send({ _tag: "AppealPhoto", id, note }),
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

/** A photo, also while it is on its way. It is the same view then, so nothing flashes. */
function PhotoCell({
  photo,
  local,
  sent,
  at,
  matches,
  onPress,
}: {
  /** Null until the server has it. */
  photo: Photo | null
  /** Where it is on this phone, when it was just added. */
  local: string | undefined
  /** How much of it is sent, while it is on its way. Null before its turn. */
  sent: number | null | undefined
  at: number
  /** Whether the phone found the own face in it. Null when it didn't compare it. */
  matches: boolean | null
  onPress: () => void
}) {
  const texts = useTexts()
  const state = photo?.state ?? "shown"
  const check = useCheck(photo?.state ?? null, sent)
  const label =
    check === "checking"
      ? texts.photos.checking
      : photo === null
        ? null
        : state !== "shown"
          ? texts.photos[state]
          : at === 0
            ? texts.photos.main
            : null
  const mark = matches === null ? null : matches ? texts.compare.matches : texts.compare.unmatched
  const covered = check === "checking" || (photo !== null && isRefused(photo))
  // What was there from the beginning doesn't have to come in.
  const isNew = useRef(false)
  useEffect(() => {
    isNew.current = true
  }, [])
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[texts.photos.one(at + 1), label, mark].filter(Boolean).join(", ")}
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
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            GENTLY,
            { backgroundColor: "rgba(20,58,54,0.45)", opacity: covered ? 1 : 0 },
          ]}
        />
        <CheckLines check={check} sent={sent} />
        {label !== null && (
          <Animated.View
            key={label}
            {...(isNew.current && { entering: FadeIn.duration(280) })}
            style={{
              position: "absolute",
              left: 5,
              bottom: 7,
              // On the small photos it can be as wide as the photo, so longer words fit.
              maxWidth: mark === null ? "92%" : "64%",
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
        {matches !== null && !covered && (
          <Animated.View
            {...(isNew.current && { entering: FadeIn.duration(280) })}
            style={{ position: "absolute", right: 5, bottom: 6 }}
          >
            <Mark matches={matches} size={30} />
          </Animated.View>
        )}
      </PhotoFrame>
    </Pressable>
  )
}

function EmptyCell({
  at,
  gap,
  getting,
  disabled,
  onPress,
}: {
  at: number
  /** What is said about it, if it is the one to fill. */
  gap: Gap | null
  /** Its photo is picked, but the phone hasn't handed it over yet. */
  getting: "no" | "yes" | "slowly"
  disabled: boolean
  onPress: () => void
}) {
  const texts = useTexts()
  const says =
    getting === "no" ? null : getting === "yes" ? texts.photos.getting : texts.photos.gettingSlowly
  const cell = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[texts.photos.add, says].filter(Boolean).join(", ")}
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
          {says !== null ? (
            <Animated.View
              entering={FadeIn.duration(280)}
              style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}
            >
              <EdgeLine radius={0} thickness={5} color={colors.ink} />
              <Text
                look="label"
                color={colors.ink}
                numberOfLines={4}
                adjustsFontSizeToFit
                style={{ fontSize: 13, lineHeight: 18, textAlign: "center", padding: 12 }}
              >
                {says}
              </Text>
            </Animated.View>
          ) : (
            <Plus />
          )}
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
