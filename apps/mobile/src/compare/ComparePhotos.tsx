import { useAtomSet } from "@effect/atom-react"
import {
  COMPARING_CONSENT,
  FaceCheckExpired,
  type MyProfile,
  type PhotoId,
  signedFor,
} from "@tact/api"
import { Cause, Exit } from "effect"
import { useCallback, useEffect, useRef, useState } from "react"
import { View } from "react-native"
import type { Photo } from "react-native-vision-camera"
import { problemOf } from "../account/problems.ts"
import { useTakeAnswer } from "../ahead.ts"
import { profileAhead, TactApi } from "../api.ts"
import { attest } from "../face/attest.ts"
import { FaceDrawing } from "../face/FaceDrawing.tsx"
import { proveApp } from "../face/proveApp.ts"
import { Scan } from "../face/Scan.tsx"
import { ScanLayout } from "../face/ScanLayout.tsx"
import { useNeedsInternet } from "../offline/Notes.tsx"
import { useLanguage, useTexts } from "../texts/useTexts.ts"
import { MainButton, SecondButton } from "../ui/Button.tsx"
import { Paper } from "../ui/Paper.tsx"
import { Screen } from "../ui/Screen.tsx"
import { Slides } from "../ui/Slides.tsx"
import { Problem, Text } from "../ui/Text.tsx"
import { useAsk } from "../useAsk.ts"
import { type Box, type Comparer, comparer, type Seen } from "./comparer.ts"
import { forgetPictures, loadPhoto, makeFolder, storePicture } from "./files.ts"
import { Result, type Unmatched } from "./Result.tsx"
import { toCompare } from "./toCompare.ts"
import { WhichFace } from "./WhichFace.tsx"

const CHANGES = { mode: "promiseExit" } as const
const ORDER = ["consent", "which", "look", "result"] as const

/** One photo and what the phone saw in it. */
interface Candidate {
  readonly id: PhotoId
  /** Its number on the profile. */
  readonly photo: number
  readonly uri: string
  readonly seen: Seen
  /** The own one. "ask" while there are several, and null when there is none to compare. */
  readonly face: Box | "ask" | "skipped" | null
}
const hasFace = (each: Candidate): each is Candidate & { readonly face: Box } =>
  each.face !== null && typeof each.face === "object"

type Trouble = "notLoaded" | "notSeen" | "expired"
type Step =
  | { readonly at: "consent" | "loading" | "which" | "scan" | "comparing" | "result" }
  | { readonly at: "trouble"; readonly trouble: Trouble }
  | { readonly at: "notSaved"; readonly code: string; readonly photos: ReadonlyArray<PhotoId> }

/** From the consent to the result. The phone compares, and the server hears only of matches. */
export function ComparePhotos({
  profile,
  onLeave,
  onPhotos,
}: {
  profile: MyProfile
  onLeave: () => void
  /** To pick another photo. */
  onPhotos: () => void
}) {
  const texts = useTexts()
  const agreed = profile.matches?.agreed === true
  const [step, setStep] = useState<Step>({ at: agreed ? "loading" : "consent" })
  const [candidates, setCandidates] = useState<ReadonlyArray<Candidate>>([])
  const looks = useRef<ReadonlyArray<Promise<string | null>>>([])
  const folder = useRef("")
  const save = useAtomSet(TactApi.mutation("SavePhotoMatches"), CHANGES)
  const take = useTakeAnswer(profileAhead)
  const internet = useNeedsInternet()

  // Whatever happens, nothing stays after this screen.
  const isHere = useRef(true)
  useEffect(() => {
    isHere.current = true
    return () => {
      isHere.current = false
      forgetPictures()
    }
  }, [])

  const latest = useRef(profile)
  useEffect(() => {
    latest.current = profile
  })

  const goOn = useCallback((all: ReadonlyArray<Candidate>) => {
    setCandidates(all)
    if (all.some(({ face }) => face === "ask")) return setStep({ at: "which" })
    // Without a face to compare, nobody has to look into the camera.
    if (!all.some(hasFace)) {
      forgetPictures()
      return setStep({ at: "result" })
    }
    looks.current = []
    setStep({ at: "scan" })
  }, [])

  const load = useCallback(async () => {
    if (comparer === null) return
    setStep({ at: "loading" })
    try {
      folder.current = makeFolder()
      const found = await findIn(latest.current, comparer)
      if (isHere.current) goOn(found)
      else forgetPictures()
    } catch (error) {
      console.warn("The photos were not loaded", error)
      if (isHere.current) setStep({ at: "trouble", trouble: "notLoaded" })
    }
  }, [goOn])

  const started = useRef(false)
  useEffect(() => {
    if (started.current || !agreed) return
    started.current = true
    void load()
  }, [agreed, load])

  const send = useCallback(
    async (code: string, photos: ReadonlyArray<PhotoId>) => {
      setStep({ at: "comparing" })
      const proof = await proveApp(signedFor({ code, photos }), attest)
      const exit = await save({ payload: { matches: { code, photos, proof } } })
      if (Exit.isSuccess(exit)) {
        take(exit.value)
        return setStep({ at: "result" })
      }
      setStep(
        Cause.squash(exit.cause) instanceof FaceCheckExpired
          ? { at: "trouble", trouble: "expired" }
          : { at: "notSaved", code, photos },
      )
    },
    [save, take],
  )

  const compare = useCallback(
    async (code: string) => {
      if (comparer === null) return
      setStep({ at: "comparing" })
      const withFace = candidates.filter(hasFace)
      const pictures = (await Promise.all(looks.current)).filter((uri) => uri !== null)
      looks.current = []
      if (!isHere.current) return
      const matches = await comparer
        .compare(pictures, withFace, folder.current)
        .catch((error: unknown) => {
          console.warn("The photos were not compared", error)
          return null
        })
      if (!isHere.current) return
      // Everything has to be loaded again then, and the photos with it.
      forgetPictures()
      if (matches === null) return setStep({ at: "trouble", trouble: "notSeen" })
      const photos = withFace.filter((_, at) => matches[at]).map(({ id }) => id)
      // The server doesn't hear that nothing matched.
      if (photos.length === 0) return setStep({ at: "result" })
      await send(code, photos)
    },
    [candidates, send],
  )

  const onPicture = useCallback((picture: Photo) => {
    const stored = storePicture(picture).catch((error: unknown) => {
      console.warn("A picture of the face was not kept", error)
      return null
    })
    looks.current = [...looks.current, stored]
  }, [])
  const onPassed = useCallback(
    ({ code }: { readonly code?: string }) => {
      if (code !== undefined) void compare(code)
    },
    [compare],
  )

  const asked = candidates.find(({ face }) => face === "ask")
  const answer = (face: Box | "skipped") =>
    goOn(candidates.map((each) => (each === asked ? { ...each, face } : each)))

  const matched = profile.matches?.photos ?? []
  const unmatched = candidates.flatMap(
    ({ id, photo, face }): ReadonlyArray<Unmatched> =>
      matched.includes(id) || face === "skipped" ? [] : [{ id, photo, noFace: face === null }],
  )

  const place =
    step.at === "consent" || step.at === "which" || step.at === "result" ? step.at : "look"
  return (
    <Slides order={ORDER} at={place}>
      {step.at === "consent" ? (
        <Consent onAgreed={load} onLeave={onLeave} />
      ) : step.at === "which" && asked !== undefined ? (
        <WhichFace
          key={asked.id}
          uri={asked.uri}
          seen={asked.seen}
          photo={asked.photo}
          onPick={answer}
          onSkip={() => answer("skipped")}
          onBack={onLeave}
        />
      ) : step.at === "result" ? (
        <Result
          photos={profile.photos}
          matched={matched}
          unmatched={unmatched}
          onLeave={onLeave}
          onPhotos={onPhotos}
        />
      ) : step.at === "scan" ? (
        <Scan onPassed={onPassed} onPicture={onPicture} onBack={onLeave} />
      ) : step.at === "trouble" || step.at === "notSaved" ? (
        <ScanLayout
          {...texts.compare.troubles[step.at === "notSaved" ? "notSaved" : step.trouble]}
          onBack={onLeave}
          done={0}
          footer={
            <View style={{ gap: 14 }}>
              {internet.note}
              <MainButton
                label={texts.common.tryAgain}
                disabled={internet.blocked}
                onPress={() =>
                  void (step.at === "notSaved" ? send(step.code, step.photos) : load())
                }
              />
            </View>
          }
        >
          <FaceDrawing sad />
        </ScanLayout>
      ) : (
        <ScanLayout title={texts.compare.working} hint=" " done={0}>
          <FaceDrawing />
        </ScanLayout>
      )}
    </Slides>
  )
}

/** Loads the photos, and finds the faces in them. */
const findIn = (profile: MyProfile, { findFaces }: Comparer) =>
  Promise.all(
    toCompare(profile).map(async (photo): Promise<Candidate> => {
      const uri = await loadPhoto(photo)
      const seen = await findFaces(uri)
      const [first] = seen.faces
      return {
        id: photo.id,
        photo: profile.photos.indexOf(photo) + 1,
        uri,
        seen,
        face: seen.faces.length > 1 ? "ask" : (first ?? null),
      }
    }),
  )

function Consent({ onAgreed, onLeave }: { onAgreed: () => Promise<void>; onLeave: () => void }) {
  const texts = useTexts()
  const language = useLanguage()
  const agree = useAtomSet(TactApi.mutation("AgreeToComparing"), CHANGES)
  const take = useTakeAnswer(profileAhead)
  const { waiting, problem, ask } = useAsk()
  const { blocked, note } = useNeedsInternet()
  const { version, text } = COMPARING_CONSENT
  // Both answers look the same, so that nobody is pushed to one of them.
  return (
    <Screen onBack={onLeave}>
      <View style={{ gap: 20, marginTop: 4 }}>
        <Text look="title" accessibilityRole="header">
          {texts.compare.title}
        </Text>
        <Paper surface="paper" seed={15} style={{ padding: 20, gap: 11 }}>
          {text[language].map((part) => (
            <Text key={part} style={{ fontSize: 15, lineHeight: 22 }}>
              {part}
            </Text>
          ))}
        </Paper>
      </View>
      <View style={{ gap: 14 }}>
        {note ?? <Problem text={problem} />}
        <View style={{ flexDirection: "row", gap: 12 }}>
          <SecondButton label={texts.compare.decline} onPress={onLeave} style={{ flex: 1 }} />
          <SecondButton
            label={texts.compare.agree}
            disabled={blocked}
            waiting={waiting && texts.loading.saving}
            onPress={() =>
              ask(async () => {
                const exit = await agree({ payload: { consent: { version, language } } })
                if (Exit.isSuccess(exit)) {
                  take(exit.value)
                  void onAgreed()
                }
                return problemOf(exit, texts)
              })
            }
            style={{ flex: 1 }}
          />
        </View>
        <Text color="soft" style={{ textAlign: "center" }}>
          {texts.compare.next}
        </Text>
      </View>
    </Screen>
  )
}
