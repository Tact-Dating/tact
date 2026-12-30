import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  APP_LEVEL,
  APP_LEVEL_HEADER,
  type Badge,
  CHAT_SUBPROTOCOL,
  ChatCommandJson,
  ChatEventJson,
  type ChatId,
  chatSocketPath,
  type HereFor,
  LikeRefused,
  type Look,
  MATCHING_CONSENT,
  MAX_PHOTOS,
  type Matching,
  MessageId,
  PhoneNumber,
  photoUploadPath,
  type SeenBy,
  squareOf,
  type Taste,
  type VideoTopic,
  videoUploadPath,
} from "@tact/api"
import { DevRpcs } from "@tact/api/dev"
import { Console, Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { testProof } from "./testProof.ts"

/**
 * Fills a server without real people, so that the feed can be tried alone. They
 * like everyone they see but each other, so whoever likes them back gets a match.
 *
 * Run it again when they are gone: after three days without the app, nobody is
 * shown. For the test server, .github/workflows/test-people.yml does that every day.
 * `pnpm test-people <address of the server>`, or none for the local one.
 *
 * A folder after the address has photos to use in place of our test pictures: up to
 * three for each person, "ola-1.jpg" and so on, and their blurs in "blurs.json".
 * This repository is public, so pictures of faces stay out of it.
 */
const url = (process.argv[2] ?? "http://localhost:1337").replace(/\/$/, "")
const ownPhotos = process.argv[3] === undefined ? null : resolve(process.argv[3])
const isLocal = new URL(url).hostname === "localhost"

/** Nobody speaks in the test video. */
const CAPTIONS = [
  { text: "Hi, I'm a test video.", from: 0.5, to: 2.5 },
  { text: "Nobody says anything here, but you can read along.", from: 2.5, to: 5 },
  { text: "Like this.", from: 5.5, to: 7 },
]

/** What a phone would make of our test pictures. */
const BLURS = {
  sunset: "W3kSLQR3eH+HZ4d4iIh4d4iPh/gY",
  night: "zOYFDQCJZo93dnh3h3Znd3iAiQeI",
  forest: "HMgVBQCId4+HeIdoiIiHd3eLgMf3",
  hello: "ztYFBAC8+5pZZkRUlbnMsMUKSQ==",
} as const

interface Picture {
  readonly file: string
  readonly blur: string | null
}

const testPicture = (name: keyof typeof BLURS, type: "jpg" | "mp4"): Picture => ({
  file: fileURLToPath(new URL(`./test-photos/${name}.${type}`, import.meta.url)),
  blur: BLURS[name],
})

/** From the folder, if it has any for this person. */
const photosOf = (person: TestPerson): ReadonlyArray<Picture> => {
  const own = ownPhotos === null ? [] : picturesIn(ownPhotos, person)
  return own.length > 0 ? own : person.photos.map((name) => testPicture(name, "jpg"))
}

const picturesIn = (folder: string, person: TestPerson) => {
  const blurs: Record<string, string> = existsSync(join(folder, "blurs.json"))
    ? JSON.parse(readFileSync(join(folder, "blurs.json"), "utf8"))
    : {}
  const name = person.name.replace("Test ", "").toLowerCase()
  return Array.from({ length: MAX_PHOTOS }, (_, at) => `${name}-${at + 1}.jpg`)
    .filter((file) => existsSync(join(folder, file)))
    .map((file): Picture => ({ file: join(folder, file), blur: blurs[file] ?? null }))
}

interface TestPerson {
  readonly name: string
  readonly born: string
  readonly sex: Matching["sex"]
  readonly look: Look
  readonly line: string
  readonly tastes: ReadonlyArray<Taste>
  readonly hereFor: HereFor
  readonly photos: ReadonlyArray<"sunset" | "night" | "forest">
  readonly video?: VideoTopic
  readonly seenBy?: SeenBy
  /** Only on the local server. The online one takes them from real dates alone. */
  readonly badges?: ReadonlyArray<Badge>
  /** In or near Warsaw. */
  readonly place: readonly [latitude: number, longitude: number]
}

const people: ReadonlyArray<TestPerson> = [
  {
    name: "Test Ola",
    born: "1995-04-02",
    sex: "woman",
    look: "burgundy",
    line: "Better in person, promise. I come with a very old dog.",
    tastes: ["conversation", "humor", "dancing", "breakfast"],
    hereFor: "longTerm",
    photos: ["sunset", "forest"],
    video: "lookingFor",
    place: [52.225, 21.01],
    badges: ["funny", "listener", "likePhotos"],
  },
  {
    name: "Test Marek",
    born: "1990-10-11",
    sex: "man",
    look: "forest",
    line: "I will beat you at Scrabble and be annoying about it.",
    tastes: ["humor", "hands"],
    hereFor: "date",
    photos: ["forest"],
    place: [52.27, 20.98],
    badges: ["kind"],
  },
  {
    name: "Test Zosia",
    born: "1997-07-19",
    sex: "woman",
    look: "plum",
    line: "Learning salsa at 29. It is going badly, come along?",
    tastes: ["dancing", "music", "kisses"],
    hereFor: "date",
    photos: ["night"],
    place: [52.24, 21.08],
    seenBy: "withoutPhotos",
  },
  {
    name: "Test Kuba",
    born: "1988-01-30",
    sex: "man",
    look: "amber",
    line: "Moved here in March and still can't find decent bread.",
    tastes: ["conversation", "curiosity", "voice", "breakfast", "music", "singing"],
    hereFor: "letsSee",
    photos: ["sunset", "night", "forest"],
    place: [52.17, 21.04],
  },
  {
    name: "Test Alex",
    born: "2000-12-05",
    sex: "non-binary",
    look: "night",
    line: "",
    tastes: ["curiosity"],
    hereFor: "friends",
    photos: ["night", "sunset"],
    place: [52.4, 20.93],
  },
]

const clientFor = (token: string) =>
  RpcClient.make(DevRpcs).pipe(
    Effect.provide(
      RpcClient.layerProtocolHttp({
        url: `${url}/rpc`,
        transformClient: HttpClient.mapRequest((request) =>
          request.pipe(
            HttpClientRequest.bearerToken(token),
            HttpClientRequest.setHeader(APP_LEVEL_HEADER, String(APP_LEVEL)),
          ),
        ),
      }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer])),
    ),
  )

/**
 * The local server believes any email. The online test server has no Google yet,
 * but lets the last five of its test numbers in with a known code.
 */
const signIn = Effect.fnUntraced(function* (at: number) {
  const guest = yield* clientFor("")
  const digit = 5 + at
  const phone = PhoneNumber.make(`+4810000000${digit}`)
  const proof = isLocal
    ? yield* testProof("google", `test-person-${at}@gmail.com`)
    : ({ _tag: "Phone", phone, code: `${digit}00001` } as const)
  return yield* guest.SignIn({ proof })
})

const add = Effect.fnUntraced(function* (person: TestPerson, at: number) {
  const { token, me } = yield* signIn(at)
  if (me.name !== null && !me.name.startsWith("Test ")) {
    yield* Console.log(`Someone else uses the number of ${person.name}, so it stays as it is`)
    return []
  }
  const client = yield* clientFor(token)
  if (me.next === "birthDate") yield* client.SetBirthDate({ birthDate: person.born })
  // Locally they came with the stand-in for Google.
  const looked = yield* client.GetMe()
  if (looked.next === "phone") {
    const phone = PhoneNumber.make(`+4850000000${at}`)
    yield* client.SendCode({ phone, language: "en" })
    const text = yield* client.ReadTestText({ ending: phone.slice(-3) })
    const code = /\d{6}/.exec(text ?? "")?.[0] ?? ""
    yield* client.SetPhone({ proof: { _tag: "Phone", phone, code } })
  }
  yield* client.SetName({ name: person.name })
  if (me.next !== null) {
    const consent = { version: MATCHING_CONSENT.version, language: "en" } as const
    const wantsToMeet = ["woman", "man", "non-binary"] as const
    yield* client.SetMatching({ matching: { sex: person.sex, wantsToMeet, consent } })
  }
  yield* client.PassFaceCheck({ result: { _tag: "OnPhone" } })

  const send = (path: string, file: string) =>
    Effect.promise(async () => {
      const body = readFileSync(file)
      const headers = { authorization: `Bearer ${token}` }
      const answer = await fetch(`${url}${path}`, { method: "PUT", headers, body })
      if (!answer.ok) throw new Error(`${file} was refused: ${answer.status}`)
    })
  const { photos, video } = yield* client.GetMyProfile()
  for (const { file, blur } of photosOf(person).slice(photos.length)) {
    yield* send(photoUploadPath(crypto.randomUUID(), blur), file)
  }
  if (person.video && video === null) {
    const { file, blur } = testPicture("hello", "mp4")
    yield* send(videoUploadPath(crypto.randomUUID(), person.video, blur), file)
  }
  const { video: shown } = yield* client.GetMyProfile()
  if (shown?.captions.length === 0) {
    yield* client.CaptionVideo({ id: shown.id, captions: CAPTIONS })
  }
  const { look, line, tastes, hereFor } = person
  yield* client.SaveProfile({
    change: {
      look,
      line,
      tastes,
      hereFor,
      languages: ["en", "pl"],
      drinking: "never",
      height: 174,
    },
  })
  yield* client.FinishProfile()
  if (isLocal && person.badges) yield* client.EarnBadges({ badges: person.badges })
  yield* client.SetSquare({ square: squareOf(...person.place) })
  yield* client.SetSeenBy({ seenBy: person.seenBy ?? "everyone" })
  return [{ id: me.id, name: person.name, client, token }]
})

/** Writes first in a chat where nobody has said anything, so there is something new to see. */
const greet = (id: ChatId, token: string) =>
  Effect.callback<void>((resume) => {
    const socket = new WebSocket(`${url.replace(/^http/, "ws")}${chatSocketPath(id)}`, [
      CHAT_SUBPROTOCOL,
      token,
    ])
    const done = () => {
      socket.close()
      resume(Effect.void)
    }
    socket.addEventListener("error", done)
    socket.addEventListener("message", ({ data }) => {
      const event = Schema.decodeUnknownSync(ChatEventJson)(data)
      if (event._tag !== "Opened" || event.messages.length > 0) return done()
      const text = "hi, I am a test, so I never answer. how is your day?"
      const hello = { _tag: "Send", id: MessageId.make(crypto.randomUUID()), text } as const
      socket.send(Schema.encodeSync(ChatCommandJson)(hello))
    })
  }).pipe(
    Effect.timeout("10 seconds"),
    Effect.catchTag("TimeoutError", () => Console.log("A chat did not answer")),
  )

const main = Effect.gen(function* () {
  const all = (yield* Effect.forEach(people, add)).flat()
  const isTest = new Set(all.map(({ id }) => id))
  for (const { name, client, token } of all) {
    const feed = yield* client.GetFeed()
    const others = feed.people.filter(({ id }) => !isTest.has(id))
    for (const { id } of others) {
      yield* client.Like({ id }).pipe(Effect.catchIf((e) => e instanceof LikeRefused, Effect.die))
    }
    for (const { id } of yield* client.ListChats()) yield* greet(id, token)
    yield* Console.log(`${name} is there and likes ${others.length} people`)
  }
}).pipe(Effect.scoped)

await Effect.runPromise(main)
