import { randomUUID } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Test from "@alchemy.run/test/Vitest"
import {
  APP_ERRORS_PATH,
  APP_LEVEL,
  APP_LEVEL_HEADER,
  CHAT_SUBPROTOCOL,
  ChatClose,
  type ChatCommand,
  ChatCommandJson,
  type ChatEvent,
  ChatEventJson,
  type ClipKind,
  chatClipUploadPath,
  chatPhotoPath,
  chatPhotoUploadPath,
  chatSocketPath,
  INBOX_PATH,
  INBOX_PING,
  type InboxEvent,
  InboxEventJson,
  MESSAGE_LIMITS,
  MessageId,
  OLDEST_LEVEL,
  type PhoneNumber,
  Photo,
  PhotoId,
  PROVIDER_RETURN_PATH,
  photoUploadPath,
  REQUESTS_A_MINUTE,
  SPEECH_VOICES,
  speechPath,
  UPDATE_NEEDED,
  Video,
  videoUploadPath,
} from "@tact/api"
import { DevRpcs, TEST_MODERATOR_KEY, TEST_PROVIDER_PATH } from "@tact/api/dev"
import { MODERATION_PATH, ModerationRpcs } from "@tact/api/moderation"
import { localState } from "alchemy"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"
import { RpcClient, RpcSerialization } from "effect/rpc"
import { expect, afterAll as vitestAfterAll, beforeAll as vitestBeforeAll } from "vitest"
import { testProof } from "../src/dev/testProof.ts"
import { newChatId, newDecisionId } from "../src/region.ts"
import { CLEAN_UP_AT } from "../src/routes.ts"
import { phoneOf } from "./startAccounts.ts"
import { SECRET_PLACE, TEST_BLUR, testJpeg } from "./testJpeg.ts"
import { longVideo, testVideo, testVoice } from "./testVideo.ts"

// Runs the real server in workerd, Cloudflare's own runtime. Time can't be moved
// there, so these chats end after a few seconds instead of 24 hours.
const LIFETIME_MS = 4000
vitestBeforeAll(() => {
  process.env.TACT_DEV_CHAT_LIFETIME = `${LIFETIME_MS} millis`
  process.env.TACT_DEV_PORT = "13371"
})
vitestAfterAll(() => {
  delete process.env.TACT_DEV_CHAT_LIFETIME
  delete process.env.TACT_DEV_PORT
})

const { default: Stack } = await import("../alchemy.run.ts")
const { test, beforeAll, afterAll, deploy, destroy } = Test.make({
  providers: Cloudflare.providers(),
  state: localState(),
  dev: true,
  stage: "test",
})
const stack = beforeAll(deploy(Stack), { timeout: 240_000 })
afterAll(destroy(Stack))

/** Each person has an address of their own. All of one address share the limit on codes. */
const protocolFor = (url: string, token: string, address = "192.0.2.1") =>
  RpcClient.layerProtocolHttp({
    url,
    transformClient: HttpClient.mapRequest((request) =>
      request.pipe(
        HttpClientRequest.bearerToken(token),
        HttpClientRequest.setHeader(APP_LEVEL_HEADER, `${APP_LEVEL}`),
        HttpClientRequest.setHeader("cf-connecting-ip", address),
      ),
    ),
  }).pipe(Layer.provide([RpcSerialization.layerJson, FetchHttpClient.layer]))
const clientFor = (url: string, token: string, address?: string) =>
  RpcClient.make(DevRpcs).pipe(Effect.provide(protocolFor(`${url}/rpc`, token, address)))
const moderatorFor = (url: string, key: string) =>
  RpcClient.make(ModerationRpcs).pipe(Effect.provide(protocolFor(url + MODERATION_PATH, key)))

const textedTo = Effect.fnUntraced(function* (
  client: Effect.Success<ReturnType<typeof clientFor>>,
  phone: PhoneNumber,
) {
  yield* client.SendCode({ phone, language: "pl" })
  const text = yield* client.ReadTestText({ ending: phone.slice(-3) })
  const code = /\d{6}/.exec(text ?? "")?.[0] ?? ""
  return { _tag: "Phone", phone, code } as const
})
const signIn = Effect.fnUntraced(function* (url: string, phone: PhoneNumber) {
  const client = yield* clientFor(url, "")
  return yield* client.SignIn({ proof: yield* textedTo(client, phone) })
})

let people = 0

const OTHER_BLUR = "zOYFDQCJZo93dnh3h3Znd3iAiQeI"

/** Goes through the whole sign-up, the way the app does. */
const signUp = Effect.fnUntraced(function* (url: string, name: string, faceCheck = true) {
  const proof = yield* testProof("google", `person${++people}@gmail.com`)
  const { token } = yield* (yield* clientFor(url, "")).SignIn({ proof })
  const client = yield* clientFor(url, token, `192.0.2.${people}`)
  yield* client.SetBirthDate({ birthDate: "1995-04-23" })
  yield* client.SetPhone({ proof: yield* textedTo(client, phoneOf(people)) })
  yield* client.SetName({ name })
  const me = yield* client.SetMatching({
    matching: { sex: "woman", wantsToMeet: ["man"], consent: { version: 1, language: "pl" } },
  })
  expect(me).toMatchObject({ name, next: null })
  if (faceCheck) yield* client.PassFaceCheck({ result: { _tag: "OnPhone" } })
  return { id: me.id, token, client }
})

/** The same, with a photo and in the feed of others. */
const join = Effect.fnUntraced(function* (url: string, name: string) {
  const person = yield* signUp(url, name)
  const everyone = ["woman", "man", "non-binary"] as const
  yield* person.client.SaveProfile({ change: { hereFor: "date", wantsToMeet: everyone } })
  const id = PhotoId.make(randomUUID())
  const sent = yield* Effect.promise(() =>
    fetch(`${url}${photoUploadPath(id, TEST_BLUR)}`, {
      method: "PUT",
      headers: { authorization: `Bearer ${person.token}`, "content-type": "image/jpeg" },
      body: testJpeg(),
    }),
  )
  expect(sent.status).toBe(200)
  yield* person.client.FinishProfile()
  // From now on the server knows that they are here.
  yield* person.client.GetFeed()
  return person
})

const connect = async (url: string, chatId: string, token: string) => {
  const events: Array<ChatEvent> = []
  let closedWith = 0
  const socket = new WebSocket(`${url.replace("http", "ws")}${chatSocketPath(chatId)}`, [
    CHAT_SUBPROTOCOL,
    token,
  ])
  socket.addEventListener("message", ({ data }) => {
    events.push(Schema.decodeUnknownSync(ChatEventJson)(data))
  })
  socket.addEventListener("close", ({ code }) => {
    closedWith = code
  })
  // Local workerd holds the connection for 10 seconds after closing it, so this
  // looks for the server's goodbye instead of waiting for the "close" event.
  const closing = () => expect.poll(() => socket.readyState).toBeGreaterThanOrEqual(2)
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve())
    socket.addEventListener("error", () => reject(new Error("The server refused the socket")))
  })
  const next = (tag: ChatEvent["_tag"]) =>
    expect.poll(() => events.some((event) => event._tag === tag), { timeout: 10_000 }).toBe(true)
  const send = (command: ChatCommand) => socket.send(Schema.encodeSync(ChatCommandJson)(command))
  return { socket, events, closing, closedWith: () => closedWith, next, send }
}

const say = (text: string): ChatCommand => ({
  _tag: "Send",
  id: MessageId.make(randomUUID()),
  text,
})

test(
  "an app can send errors without saying who it is, and nothing else gets in",
  Effect.gen(function* () {
    const { url = "" } = yield* stack
    const error = {
      what: "The camera failed",
      kind: "TypeError",
      code: null,
      message: "Cannot read property 'photo' of undefined",
      frames: ["save 1:2"],
      screen: "chat/[id]",
      version: "0.1.0",
      build: "",
      platform: "ios",
      system: "27.2",
    }
    const send = (body: unknown) =>
      Effect.promise(() =>
        fetch(url + APP_ERRORS_PATH, { method: "POST", body: JSON.stringify(body) }),
      ).pipe(Effect.map(({ status }) => status))
    expect(
      yield* send([
        error,
        { ...error, message: "Cannot find Ola Nowak" },
        { ...error, screen: "chat/eu_chat_1, Ola" },
        { ...error, phone: "+48 600 000 000" },
      ]),
    ).toBe(204)
    expect(yield* send("nonsense")).toBe(400)
    expect(yield* send("x".repeat(40_000))).toBe(413)
    const seen = yield* (yield* moderatorFor(url, TEST_MODERATOR_KEY)).ListAppErrors()
    expect(seen.map((each) => each.error)).toEqual([error])
    expect(seen[0]?.times).toBe(2)
  }),
)

test(
  "two people who like each other get one chat, and see each other's photo there",
  Effect.gen(function* () {
    const { url = "" } = yield* stack
    const [ola, marek] = [yield* join(url, "Ola"), yield* join(url, "Marek")]
    const idsOf = (client: typeof ola.client) =>
      Effect.map(client.GetFeed(), ({ people }) => people.map(({ id }) => id))
    expect(yield* idsOf(ola.client)).toEqual([marek.id])
    expect(yield* idsOf(marek.client)).toEqual([ola.id])

    expect(yield* ola.client.Like({ id: marek.id })).toEqual({ match: null })
    const { match } = yield* marek.client.Like({ id: ola.id })
    expect(match).toMatchObject({ peer: { id: ola.id, name: "Ola" }, photo: { state: "shown" } })
    expect(yield* idsOf(ola.client)).toEqual([])
    const [chat] = yield* ola.client.ListChats()
    expect(chat).toMatchObject({ id: match?.id, peer: { name: "Marek" } })

    const live = yield* Effect.promise(() => connect(url, match?.id ?? "", ola.token))
    yield* Effect.promise(() => live.next("Opened"))
    live.socket.close()

    yield* ola.client.SetFilters({
      filters: { minAge: 18, maxAge: 20, maxDistance: 50, wantsToMeet: ["man"] },
    })
    expect((yield* ola.client.GetFeed()).filters.maxAge).toBe(20)
    expect(yield* ola.client.SetSeenBy({ seenBy: "nobody" })).toBe("nobody")
    expect(yield* ola.client.GetSeenBy()).toBe("nobody")
  }),
  { timeout: 30_000 },
)

test(
  "a diamond opens a chat with a note, and shows no hidden photos before an answer",
  Effect.gen(function* () {
    const { url = "" } = yield* stack
    const [ola, marek] = [yield* join(url, "Ola"), yield* join(url, "Marek")]
    yield* ola.client.SetSeenBy({ seenBy: "withoutPhotos" })
    yield* marek.client.GetFeed()
    const note = { id: MessageId.make(randomUUID()), to: ola.id, text: "which class is it?" }
    const refused = yield* Effect.flip(marek.client.SendNote(note))
    expect(refused).toMatchObject({ _tag: "NoteRefused", reason: "noDiamonds" })
    const purchase = { _tag: "StandIn", id: randomUUID(), pack: "diamonds7" } as const
    expect((yield* marek.client.BuyDiamonds({ purchase })).balance).toBe(7)
    const { chatId, chat } = yield* marek.client.SendNote(note)
    expect((yield* marek.client.GetDiamonds()).balance).toBe(6)

    const listed = Effect.map(marek.client.ListChats(), (chats) =>
      chats.find(({ id }) => id === chatId),
    )
    expect(yield* listed).toMatchObject({ peer: { name: "Ola" }, photo: null })
    // The app opens the chat with this, before it has the list.
    expect(chat).toEqual(yield* listed)
    expect((yield* ola.client.ListChats())[0]).toMatchObject({
      photo: { state: "shown", blur: TEST_BLUR },
    })

    const live = yield* Effect.promise(() => connect(url, chatId, ola.token))
    yield* Effect.promise(() => live.next("Opened"))
    expect(live.events[0]).toMatchObject({
      messages: [{ id: note.id, from: marek.id, text: note.text }],
      status: { waitsFor: ola.id },
    })
    live.send(say("salsa"))
    yield* Effect.promise(() => live.next("MessageAdded"))
    yield* Effect.promise(() => live.next("StatusChanged"))
    live.socket.close()
    const photoOf = Effect.map(listed, (chat) => chat?.photo?.state)
    yield* Effect.promise(() => expect.poll(() => Effect.runPromise(photoOf)).toBe("shown"))
  }),
  { timeout: 30_000 },
)

test(
  "every Cloudflare resource is named tact-eu-",
  Effect.gen(function* () {
    yield* stack
    // What Alchemy recorded about each resource, so new ones are checked too.
    const folder = new URL("../.alchemy/state/tact-eu/test/", import.meta.url)
    const files = readdirSync(folder).filter((file) => !file.startsWith("__"))
    expect(files.length).toBeGreaterThanOrEqual(2)
    for (const file of files) {
      const { attr } = JSON.parse(readFileSync(new URL(file, folder), "utf8"))
      const names = Object.entries(attr).filter(([key]) => key === "name" || key.endsWith("Name"))
      expect(names, file).not.toEqual([])
      // A local bucket has a made-up name. A real one gets it like all others.
      const real = names.filter(([, name]) => !String(name).startsWith("dev:"))
      for (const [, name] of real) expect(name, file).toMatch(/^tact-eu-/)
      for (const className of Object.keys(attr.durableObjectNamespaces ?? {})) {
        expect(className).toMatch(/^TactEu/)
      }
    }
  }),
)

test(
  "a cancelled first request does not freeze the server",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      for (const path of ["/rpc", "/health"]) {
        const cancel = new AbortController()
        const first = fetch(`${url}${path}`, {
          method: path === "/rpc" ? "POST" : "GET",
          headers: { [APP_LEVEL_HEADER]: `${APP_LEVEL}` },
          signal: cancel.signal,
        }).catch(() => undefined)
        cancel.abort()
        await first
      }
      const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(10_000) })
      expect(response.status).toBe(200)
    })
    yield* signUp(url as string, "First")
  }).pipe(Effect.scoped),
)

test(
  "two people chat live, and the chat ends for both",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    expect((yield* ania.client.ListTestPeople()).map((each) => each.id)).toContain(marek.id)
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    expect((yield* marek.client.ListChats()).map((each) => each.id)).toContain(chat.id)

    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      await a.next("Opened")
      await b.next("Opened")
      expect(b.events[0]).toMatchObject({ peer: { name: "Ania" }, messages: [] })

      a.send(say("Hi Marek"))
      await b.next("MessageAdded")
      expect(b.events.at(-1)).toMatchObject({ message: { text: "Hi Marek", from: ania.id } })

      await a.next("Ended")
      await b.next("Ended")
      await a.closing()
      await b.closing()

      const late = await connect(url, chat.id, ania.token)
      await late.closing()
      expect(late.events).toEqual([{ _tag: "Ended" }])
    })
    expect((yield* ania.client.ListChats()).map((each) => each.id)).not.toContain(chat.id)
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "blocking and reporting end the chat for both, and the report keeps a copy",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const ola = yield* signUp(url, "Ola")
    const talkTo = Effect.fnUntraced(function* (other: typeof marek) {
      const chat = yield* ania.client.StartTestChat({ with: other.id })
      const live = yield* Effect.promise(() => connect(url, chat.id, other.token))
      yield* Effect.promise(async () => {
        // A slow computer needs longer than these chats last.
        live.send({ _tag: "Keep", keep: true })
        live.send(say("I know where you live"))
        const mine = await connect(url, chat.id, ania.token)
        mine.send({ _tag: "Keep", keep: true })
        await live.next("MessageAdded")
      })
      return { chat, live }
    })

    const { chat, live } = yield* talkTo(marek)
    yield* ania.client.Report({ id: marek.id, reason: "threats", note: "Please help" })
    yield* Effect.promise(() => live.next("Ended"))
    // Nothing says who ended it, or how.
    expect(live.events.map((event) => event._tag)).not.toContain("SaidGoodbye")
    for (const { client } of [ania, marek]) {
      expect((yield* client.ListChats()).map((each) => each.id)).not.toContain(chat.id)
    }

    const other = yield* talkTo(ola)
    yield* ania.client.Block({ id: ola.id })
    yield* Effect.promise(() => other.live.next("Ended"))
    expect(yield* ania.client.ListBlocked()).toMatchObject([
      { id: ola.id, name: "Ola", photo: null },
      { id: marek.id, name: "Marek", photo: null },
    ])
    expect(yield* ola.client.ListBlocked()).toEqual([])
    yield* ania.client.Unblock({ id: ola.id })
    expect((yield* ania.client.ListBlocked()).map((each) => each.id)).toEqual([marek.id])
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "the inbox tells the app live what is new, and what is over",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const listen = async (token: string) => {
      const events: Array<InboxEvent> = []
      const answers: Array<unknown> = []
      const socket = new WebSocket(`${url.replace("http", "ws")}${INBOX_PATH}`, [
        CHAT_SUBPROTOCOL,
        token,
      ])
      socket.addEventListener("message", ({ data }) => {
        if (String(data).startsWith("{")) {
          events.push(Schema.decodeUnknownSync(InboxEventJson)(data))
        } else answers.push(data)
      })
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("open", () => resolve())
        socket.addEventListener("error", () => reject(new Error("The server refused the socket")))
      })
      return { socket, events, answers }
    }
    yield* Effect.promise(() => expect(listen("someone-else")).rejects.toThrow())

    const inbox = yield* Effect.promise(() => listen(marek.token))
    yield* Effect.promise(() =>
      expect.poll(() => inbox.events).toEqual([{ _tag: "Inbox", chats: [] }]),
    )
    // There is no such photo, but his app is told anyway.
    yield* marek.client.DecideMyPhoto({ id: PhotoId.make(randomUUID()), state: "shown" })
    yield* Effect.promise(() =>
      expect.poll(() => inbox.events.at(-1)).toEqual({ _tag: "ProfileChanged" }),
    )
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const last = () => expect.poll(() => inbox.events.at(-1))
      await last().toMatchObject({ _tag: "ChatChanged", chat: { id: chat.id, isNew: true } })
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      // A slow computer needs longer than these chats last.
      for (const each of [a, b]) each.send({ _tag: "Keep", keep: true })
      await last().toMatchObject({ chat: { endsAt: null } })
      a.send(say("Hi Marek"))
      await last().toMatchObject({ chat: { unread: 1, yourTurn: true } })
      inbox.socket.send(INBOX_PING)
      await expect.poll(() => inbox.answers).toEqual(["pong"])

      const second = await listen(marek.token)
      await expect
        .poll(() => second.events)
        .toMatchObject([{ _tag: "Inbox", chats: [{ id: chat.id, unread: 1 }] }])
      await Effect.runPromise(marek.client.MessagesArrived({ chats: [{ id: chat.id, seq: 1 }] }))
      await expect.poll(() => a.events.at(-1)).toMatchObject({ receipts: { arrived: 1, read: 0 } })
      b.send({ _tag: "Read", seq: 1 })
      await expect.poll(() => a.events.at(-1)).toMatchObject({ receipts: { arrived: 1, read: 1 } })
      await last().toMatchObject({ chat: { unread: 0, isNew: false } })

      a.send({ _tag: "Goodbye", line: "badTime" })
      await b.next("SaidGoodbye")
      await a.next("Ended")
      await last().toMatchObject({ chat: { saidGoodbye: true } })
      b.send({ _tag: "GoodbyeSeen" })
      await last().toEqual({ _tag: "ChatGone", id: chat.id })
      for (const { socket } of [a, b, inbox, second]) socket.close()
    })
    expect(yield* marek.client.ListChats()).toEqual([])
    // Nothing is left of the chat, but he can still report her.
    expect(yield* marek.client.ListEndedChats()).toMatchObject([{ id: ania.id, name: "Ania" }])
    yield* marek.client.Report({ id: ania.id, reason: "threats", note: "She wrote it before" })
    expect(yield* marek.client.ListEndedChats()).toEqual([])
    expect(yield* marek.client.ListBlocked()).toMatchObject([{ name: "Ania" }])
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "signing out the other phones also closes what they have open",
  Effect.gen(function* () {
    const { url = "" } = yield* stack
    const ania = yield* signUp(url, "Ania")
    const proof = yield* testProof("google", `person${people}@gmail.com`)
    const lost = yield* (yield* clientFor(url, "")).SignIn({ proof })
    expect(lost.me.id).toBe(ania.id)
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const open = await connect(url, chat.id, lost.token)
      const his = await connect(url, chat.id, marek.token)
      const inbox = new WebSocket(`${url.replace("http", "ws")}${INBOX_PATH}`, [
        CHAT_SUBPROTOCOL,
        lost.token,
      ])
      await expect.poll(() => inbox.readyState).toBe(1)
      for (const each of [open, his]) await each.next("Opened")
      await Effect.runPromise(ania.client.SignOutOthers())
      await open.closing()
      await expect.poll(() => inbox.readyState).toBeGreaterThanOrEqual(2)
      expect(open.events.some(({ _tag }) => _tag === "Ended")).toBe(false)
      expect(his.socket.readyState).toBe(1)
      await expect(connect(url, chat.id, lost.token)).rejects.toThrow()
      const again = await connect(url, chat.id, ania.token)
      for (const { socket } of [his, again]) socket.close()
    })
    const refused = yield* Effect.flip((yield* clientFor(url, lost.token)).GetMe())
    expect(refused).toMatchObject({ _tag: "Unauthorized" })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a chat both people keep outlives its time",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      a.send(say("Shall we keep this?"))
      a.send({ _tag: "Keep", keep: true })
      b.send({ _tag: "Keep", keep: true })
      await expect
        .poll(() => b.events.at(-1), { timeout: 5000 })
        .toMatchObject({ _tag: "StatusChanged", status: { endsAt: null } })
      await new Promise((resolve) => setTimeout(resolve, LIFETIME_MS + 1000))

      const again = await connect(url, chat.id, marek.token)
      await again.next("Opened")
      expect(again.events[0]).toMatchObject({
        status: { endsAt: null },
        messages: [{ text: "Shall we keep this?" }],
      })
      for (const each of [a, b, again]) each.socket.close()
    })
    const listed = (yield* ania.client.ListChats()).find((each) => each.id === chat.id)
    expect(listed?.endsAt).toBeNull()
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a flood of messages stops at the limit, and only its sender is told",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      const { messages } = MESSAGE_LIMITS[0]
      for (let n = 0; n < messages + 5; n++) a.send(say(`${n}`))
      const count = (events: Array<ChatEvent>, tag: ChatEvent["_tag"]) =>
        events.filter((event) => event._tag === tag).length
      await expect.poll(() => count(a.events, "SendRefused")).toBe(5)
      await expect.poll(() => count(b.events, "MessageAdded")).toBe(messages)
      expect(count(b.events, "SendRefused")).toBe(0)
      for (const each of [a, b]) each.socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a flood in one chat ends the connection, even when nothing is stored",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      for (let n = 0; n < REQUESTS_A_MINUTE; n++) a.send({ _tag: "Keep", keep: n % 2 === 0 })
      await a.closing()
      await expect.poll(a.closedWith, { timeout: 15_000 }).toBe(ChatClose.tooFast)
      await expect(connect(url, chat.id, ania.token)).rejects.toThrow()
      const b = await connect(url, chat.id, marek.token)
      await b.next("Opened")
      b.socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "limits what one person sends in all chats together",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const sent: Array<ChatEvent["_tag"]> = []
    for (let n = 0; n < 3; n++) {
      const chat = yield* ania.client.StartTestChat({ with: marek.id })
      yield* Effect.promise(async () => {
        const a = await connect(url, chat.id, ania.token)
        await a.next("Opened")
        for (let each = 0; each < 18; each++) a.send(say(`${each}`))
        await expect.poll(() => a.events.length).toBe(19)
        sent.push(...a.events.slice(1).map((event) => event._tag))
        a.socket.close()
      })
    }
    expect(sent.filter((tag) => tag === "MessageAdded").length).toBe(40)
    expect(sent.slice(40).every((tag) => tag === "SendRefused")).toBe(true)
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "sign-up can't be skipped, and an account survives signing out",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const proof = yield* testProof("google", "server-test@example.com")
    const stranger = yield* clientFor(url, "")
    const { token, me } = yield* stranger.SignIn({ proof })
    const client = yield* clientFor(url, token)
    expect((yield* Effect.flip(client.ListChats()))._tag).toBe("SignUpUnfinished")
    yield* Effect.promise(() => expect(connect(url, newChatId(), token)).rejects.toThrow())
    yield* client.SignOut()
    expect((yield* Effect.flip(client.GetMe()))._tag).toBe("Unauthorized")
    const again = yield* testProof("google", "server-test@example.com")
    expect((yield* stranger.SignIn({ proof: again })).me.id).toBe(me.id)
  }).pipe(Effect.scoped),
)

test(
  "without a face check nobody sees you, and you can't chat",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek", false)
    const seen = Effect.map(ania.client.ListTestPeople(), (all) => all.map((each) => each.id))
    const start = marek.client.StartTestChat({ with: ania.id })

    expect(yield* seen).not.toContain(marek.id)
    // Looking around works already.
    expect((yield* marek.client.ListTestPeople()).map((each) => each.id)).toContain(ania.id)
    expect((yield* Effect.flip(start))._tag).toBe("FaceCheckNeeded")

    const passed = yield* marek.client.PassFaceCheck({ result: { _tag: "OnPhone" } })
    expect(passed.faceCheck.state).toBe("passed")
    expect(yield* seen).toContain(marek.id)
    const chat = yield* start
    yield* Effect.promise(async () => {
      const open = await connect(url, chat.id, marek.token)
      await open.next("Opened")
      open.socket.close()
    })

    expect((yield* marek.client.AskMeForFaceCheck()).faceCheck.state).toBe("neededAgain")
    expect(yield* seen).not.toContain(marek.id)
    yield* Effect.promise(async () => {
      await expect(connect(url, chat.id, marek.token)).rejects.toThrow()
      const other = await connect(url, chat.id, ania.token)
      await other.next("Opened")
      other.socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "withdrawing the consent stops the chats, and agreeing again goes on",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    const b = yield* Effect.promise(() => connect(url, chat.id, marek.token))
    yield* ania.client.WithdrawConsent()
    expect((yield* Effect.flip(ania.client.ListChats()))._tag).toBe("ConsentWithdrawn")
    expect((yield* marek.client.ListTestPeople()).map((each) => each.id)).not.toContain(ania.id)
    yield* Effect.promise(async () => {
      await expect(connect(url, chat.id, ania.token)).rejects.toThrow()
      await b.next("StatusChanged")
      expect(b.events.at(-1)).toMatchObject({ status: { paused: true } })
    })
    const back = yield* ania.client.AgreeAgain({ consent: { version: 1, language: "en" } })
    expect(back.consent?.withdrawnAt).toBeNull()
    yield* Effect.promise(async () => {
      await expect.poll(() => b.events.at(-1)).toMatchObject({ status: { paused: false } })
      b.socket.close()
    })
    expect((yield* ania.client.ListChats()).map((each) => each.id)).toContain(chat.id)
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "deleting the account ends its chats for both, and the login rests",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const proof = () => testProof("google", "leaving@example.com")
    const stranger = yield* clientFor(url, "")
    const { token } = yield* stranger.SignIn({ proof: yield* proof() })
    const ania = yield* clientFor(url, token)
    yield* ania.SetBirthDate({ birthDate: "1995-04-23" })
    // Refused by the server, whatever the app does.
    expect((yield* ania.GetMe()).next).toBe("phone")
    expect((yield* Effect.flip(ania.ListChats()))._tag).toBe("SignUpUnfinished")
    yield* ania.SetPhone({ proof: yield* textedTo(ania, phoneOf(++people)) })
    yield* ania.SetName({ name: "Ania" })
    yield* ania.SetMatching({
      matching: { sex: "woman", wantsToMeet: ["man"], consent: { version: 1, language: "en" } },
    })
    yield* ania.PassFaceCheck({ result: { _tag: "OnPhone" } })
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.StartTestChat({ with: marek.id })
    const b = yield* Effect.promise(() => connect(url, chat.id, marek.token))
    // A kept chat has no end of its own, so only the deletion can end it.
    const a = yield* Effect.promise(() => connect(url, chat.id, token))
    a.send({ _tag: "Keep", keep: true })
    b.send({ _tag: "Keep", keep: true })
    yield* Effect.promise(() =>
      expect.poll(() => b.events.at(-1)).toMatchObject({ status: { endsAt: null } }),
    )

    yield* ania.DeleteAccount()
    yield* Effect.promise(() => b.next("Ended"))
    expect((yield* Effect.flip(ania.GetMe()))._tag).toBe("Unauthorized")
    expect((yield* marek.client.ListChats()).map((each) => each.id)).not.toContain(chat.id)
    const refused = yield* Effect.flip(stranger.SignIn({ proof: yield* proof() }))
    expect(refused).toMatchObject({ reason: "resting" })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "the hourly clean-up runs",
  Effect.gen(function* () {
    const { url } = yield* stack
    yield* Effect.promise(async () => {
      const cron = encodeURIComponent(CLEAN_UP_AT)
      const response = await fetch(`${url}/cdn-cgi/handler/scheduled?cron=${cron}`)
      expect(response.status).toBe(200)
      expect((await fetch(`${url}/health/clean-up`)).status).toBe(200)
    })
  }),
)

test(
  "an app that is too old is asked to update",
  Effect.gen(function* () {
    const { url } = yield* stack
    const ask = (headers: Record<string, string>) =>
      Effect.promise(() => fetch(`${url}/rpc`, { method: "POST", body: "[]", headers }))
    expect((yield* ask({ [APP_LEVEL_HEADER]: `${OLDEST_LEVEL - 1}` })).status).toBe(UPDATE_NEEDED)
    expect((yield* ask({ [APP_LEVEL_HEADER]: `${OLDEST_LEVEL}` })).status).toBe(200)
  }),
)

test(
  "someone under 18 leaves nothing behind",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const phone = phoneOf(++people)
    const { token } = yield* signIn(url, phone)
    const client = yield* clientFor(url, token)
    const thisYear = new Date().getFullYear()
    const refused = yield* Effect.flip(client.SetBirthDate({ birthDate: `${thisYear - 10}-01-01` }))
    expect(refused).toMatchObject({ _tag: "AccountError", reason: "tooYoung" })
    expect((yield* Effect.flip(client.GetMe()))._tag).toBe("Unauthorized")
  }).pipe(Effect.scoped),
)

test(
  "passes a login from Google or Apple on to the app",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    yield* Effect.promise(async () => {
      const back = (form: Record<string, string>) =>
        fetch(`${url}${PROVIDER_RETURN_PATH}`, {
          method: "POST",
          body: new URLSearchParams(form),
          redirect: "manual",
        })
      const state = "secret.tact://signin"
      const passed = await back({ state, id_token: "a.b.c", code: "unused" })
      expect(passed.status).toBe(303)
      expect(passed.headers.get("location")).toBe(
        `tact://signin#${new URLSearchParams({ state, id_token: "a.b.c" })}`,
      )
      const cancelled = await back({ state, error: "access_denied" })
      expect(cancelled.headers.get("location")).toContain("error=access_denied")
      expect((await back({ id_token: "a.b.c" })).status).toBe(400)
      const page = await fetch(`${url}${TEST_PROVIDER_PATH}`)
      expect(await page.text()).toContain("Not the real")
    })
  }),
)

test(
  "the server refuses strangers and unreadable messages",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const nobody = yield* clientFor(url, "made-up-token")
    const refused = yield* Effect.flip(nobody.ListChats())
    expect(refused._tag).toBe("Unauthorized")
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      await expect(connect(url, chat.id, "made-up-token")).rejects.toThrow()
      const a = await connect(url, chat.id, ania.token)
      a.socket.send("not a command")
      await a.closing()
      const wrongChat = await connect(url, newChatId(), ania.token)
      await wrongChat.closing()
      expect(wrongChat.events).toEqual([{ _tag: "Ended" }])
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a photo in a chat reaches the other person and is deleted with the chat",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const zofia = yield* signUp(url, "Zofia")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      for (const each of [a, b]) each.send({ _tag: "Keep", keep: true })
      await expect.poll(() => a.events.at(-1)).toMatchObject({ status: { endsAt: null } })

      const small = testJpeg()
      const large = Uint8Array.from([
        ...small.slice(0, small.length - 2),
        ...Array(1_200_000).fill(7),
        ...[0xff, 0xd9],
      ])
      const send = async (token: string, body: Uint8Array<ArrayBuffer>, id = randomUUID()) => {
        const answer = await fetch(`${url}${chatPhotoPath(chat.id, id)}`, {
          method: "PUT",
          headers: { authorization: `Bearer ${token}` },
          body,
        })
        return { status: answer.status, body: await answer.text() }
      }
      const id = randomUUID()
      expect(await send(ania.token, large, id)).toEqual({ status: 204, body: "" })
      await b.next("MessageAdded")
      const added = b.events.find((event) => event._tag === "MessageAdded")
      expect(added).toMatchObject({
        message: { id, text: "", photo: { state: "shown", width: 1200, height: 1600 } },
      })
      const load = async (path = added?.message.photo?.path ?? "") => {
        const loaded = await fetch(`${url}${path}`)
        const body = Buffer.from(await loaded.arrayBuffer())
        return { status: loaded.status, body, cache: loaded.headers.get("cache-control") }
      }
      const loaded = await load()
      expect(loaded).toMatchObject({ status: 200, cache: "private, no-store" })
      expect(loaded.body.length).toBeGreaterThan(1_200_000)
      expect(loaded.body.includes(SECRET_PLACE)).toBe(false)
      expect((await load(`${chatPhotoPath(chat.id, id)}?key=guess`)).status).toBe(404)

      const asked = await fetch(
        `${url}${chatPhotoUploadPath(chat.id, randomUUID(), { blur: null, asksPerson: true })}`,
        { method: "PUT", headers: { authorization: `Bearer ${ania.token}` }, body: small },
      )
      expect(asked.status).toBe(204)
      await expect
        .poll(() => b.events.at(-1))
        .toMatchObject({ message: { photo: { state: "checking" } } })

      expect(await send(zofia.token, small)).toMatchObject({
        status: 422,
        body: '{"reason":"gone"}',
      })
      expect(await send(ania.token, testJpeg(100, 100))).toMatchObject({
        body: '{"reason":"tooSmall"}',
      })
      expect((await send("made-up", small)).status).toBe(401)

      a.send({ _tag: "Goodbye", line: "noMatch" })
      await b.next("SaidGoodbye")
      expect((await load()).status).toBe(404)
      for (const { socket } of [a, b]) socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a voice message and a round video can be played by the other person",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      for (const each of [a, b]) each.send({ _tag: "Keep", keep: true })
      await expect.poll(() => a.events.at(-1)).toMatchObject({ status: { endsAt: null } })

      const send = async (
        kind: ClipKind,
        body: Uint8Array<ArrayBuffer>,
        bars = "",
        asksPerson = false,
      ) => {
        const blur = kind === "circle" ? TEST_BLUR : null
        const id = MessageId.make(randomUUID())
        const answer = await fetch(
          `${url}${chatClipUploadPath(chat.id, id, { kind, bars, blur, asksPerson })}`,
          {
            method: "PUT",
            headers: { authorization: `Bearer ${ania.token}` },
            body,
          },
        )
        return { id, status: answer.status }
      }
      const last = () => {
        const event = b.events.at(-1)
        return event?._tag === "MessageAdded" ? event.message : null
      }
      const load = async (range: string) => {
        const loaded = await fetch(`${url}${last()?.clip?.path}`, { headers: { range } })
        const { status, headers } = loaded
        const body = Buffer.from(await loaded.arrayBuffer())
        return { status, type: headers.get("content-type"), body }
      }

      const voice = await send("voice", testVoice(), "0123456789")
      expect(voice.status).toBe(204)
      await expect.poll(last).toMatchObject({
        id: voice.id,
        clip: { kind: "voice", state: "shown", seconds: 7, bars: "0123456789", words: null },
      })
      expect(await load("bytes=0-1")).toMatchObject({ status: 206, type: "audio/mp4" })
      expect((await load("bytes=0-")).body.includes("52.2297N")).toBe(false)
      a.send({ _tag: "Words", id: voice.id, words: "Coffee tomorrow?" })
      await expect.poll(last).toMatchObject({ clip: { words: "Coffee tomorrow?" } })

      const circle = await send("circle", longVideo())
      expect(circle.status).toBe(204)
      await expect
        .poll(last)
        .toMatchObject({ id: circle.id, clip: { kind: "circle", seconds: 8, blur: TEST_BLUR } })
      const middle = await load("bytes=1999998-2000003")
      expect(middle).toMatchObject({ status: 206, type: "video/mp4" })
      expect(middle.body.length).toBe(6)

      const asked = await send("circle", testVideo(), "", true)
      expect(asked.status).toBe(204)
      await expect.poll(last).toMatchObject({ id: asked.id, clip: { state: "checking" } })

      expect((await send("voice", testVideo())).status).toBe(422)
      expect((await send("circle", testVoice())).status).toBe(422)
      expect((await send("voice", testVoice(), "loud")).status).toBe(404)
      a.send({ _tag: "Goodbye", line: "noMatch" })
      await b.next("SaidGoodbye")
      for (const { socket } of [a, b]) socket.close()
    })
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a moderator sees the reported chat with its photo, and closes the account",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const ania = yield* signUp(url, "Ania")
    const marek = yield* signUp(url, "Marek")
    const chat = yield* ania.client.StartTestChat({ with: marek.id })
    const live = yield* Effect.promise(async () => {
      const a = await connect(url, chat.id, ania.token)
      const b = await connect(url, chat.id, marek.token)
      for (const each of [a, b]) each.send({ _tag: "Keep", keep: true })
      const sent = await fetch(`${url}${chatPhotoPath(chat.id, randomUUID())}`, {
        method: "PUT",
        headers: { authorization: `Bearer ${marek.token}` },
        body: testJpeg(),
      })
      expect(sent.status).toBe(204)
      const circle = MessageId.make(randomUUID())
      const filmed = await fetch(
        `${url}${chatClipUploadPath(chat.id, circle, { kind: "circle", bars: "", blur: null, asksPerson: false })}`,
        {
          method: "PUT",
          headers: { authorization: `Bearer ${marek.token}` },
          body: longVideo(),
        },
      )
      expect(filmed.status).toBe(204)
      return b
    })
    yield* ania.client.Report({
      id: marek.id,
      reason: "sexual",
      note: "",
      page: { page: "details" },
    })

    for (const key of ["", "made-up", marek.token]) {
      const refused = yield* Effect.flip((yield* moderatorFor(url, key)).GetQueue())
      expect(refused._tag).toBe("Unauthorized")
    }
    const moderator = yield* moderatorFor(url, TEST_MODERATOR_KEY)
    const { queue } = yield* moderator.GetQueue()
    expect(queue.cases.map((each) => each.about)).toContain(marek.id)
    const { reports } = yield* moderator.OpenCase({ about: marek.id })
    const path = reports[0]?.copy?.messages[0]?.photo?.path ?? ""
    const picture = yield* Effect.promise(() => fetch(`${url}${path}`))
    expect(picture.status).toBe(200)
    expect(picture.headers.get("cache-control")).toBe("private, no-store")
    const clip = reports[0]?.copy?.messages[1]?.clip?.path ?? ""
    const headers = { range: "bytes=1999998-2000003" }
    const middle = yield* Effect.promise(() => fetch(`${url}${clip}`, { headers }))
    expect(middle.status).toBe(206)
    expect((yield* Effect.promise(() => middle.arrayBuffer())).byteLength).toBe(6)

    const id = newDecisionId()
    const about = marek.id
    yield* moderator.DecideCase({
      id,
      about,
      reports: reports.map((report) => report.id),
      measure: "closed",
      rule: "sexual",
      note: "",
    })
    const isWaiting = Effect.map(moderator.GetQueue(), ({ queue }) =>
      queue.cases.some((each) => each.about === about),
    )
    const { decided, people } = yield* moderator.GetQueue()
    expect(decided).toMatchObject([{ id, about, outcome: "closed" }])
    expect(people.find((each) => each.id === about)?.name).toBe("Marek")
    expect(yield* isWaiting).toBe(false)
    expect((yield* marek.client.GetMe()).decision).toBeNull()
    yield* moderator.TakeBack({ id })
    expect(yield* isWaiting).toBe(true)

    // This one doesn't wait.
    yield* moderator.LockMaterial({ id: newDecisionId(), about })
    expect((yield* moderator.GetQueue()).queue.locked).toMatchObject([{ about }])
    const closed = yield* marek.client.GetMe()
    expect(closed.decision).toMatchObject({ measure: "closed", appeal: "possible" })
    expect((yield* Effect.flip(marek.client.ListChats()))._tag).toBe("AccountClosed")
    const { answers } = yield* ania.client.GetSafetyNews()
    expect(answers).toMatchObject([{ name: "Marek", acted: true }])
    live.socket.close()
  }).pipe(Effect.scoped),
  60_000,
)

test(
  "a photo is stored, shown without its place, and gone with the account",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const { token, client } = yield* signUp(url, "Ania")
    // As large as phones send them, to see that it fits through everything.
    const pictureOf = (size: number) => {
      const small = testJpeg()
      const cut = small.length - 2
      return Uint8Array.from([...small.slice(0, cut), ...Array(size).fill(7), 0xff, 0xd9])
    }
    const send = (body: Uint8Array<ArrayBuffer>, id: string = randomUUID(), as = token) =>
      Effect.promise(() =>
        fetch(`${url}${photoUploadPath(id, "not a blur")}`, {
          method: "PUT",
          headers: { authorization: `Bearer ${as}` },
          body,
        }),
      )
    const response = yield* send(pictureOf(900_000))
    expect(response.status).toBe(200)
    const photo = Schema.decodeUnknownSync(Photo)(yield* Effect.promise(() => response.json()))
    expect(photo).toMatchObject({ state: "shown", blur: null })
    // One from before phones made these gets it later, and only once.
    for (const blur of [TEST_BLUR, OTHER_BLUR]) {
      const { photos } = yield* client.BlurPhoto({ id: photo.id, blur })
      expect(photos[0]?.blur).toBe(TEST_BLUR)
    }

    const load = Effect.promise(async () => {
      const loaded = await fetch(`${url}${photo.path}`)
      return {
        status: loaded.status,
        type: loaded.headers.get("content-type"),
        body: Buffer.from(await loaded.arrayBuffer()),
      }
    })
    const loaded = yield* load
    expect(loaded).toMatchObject({ status: 200, type: "image/jpeg" })
    expect(loaded.body.length).toBeGreaterThan(900_000)
    expect(loaded.body.includes(SECRET_PLACE)).toBe(false)

    const small = yield* send(testJpeg(100, 100))
    expect(small.status).toBe(422)
    expect(yield* Effect.promise(() => small.json())).toEqual({ reason: "tooSmall" })
    expect((yield* send(testJpeg(), randomUUID(), "made-up")).status).toBe(401)
    expect((yield* send(pictureOf(1_600_000))).status).toBe(413)
    expect((yield* send(testJpeg(), "no-id")).status).toBe(404)

    // Nobody has put the speech files into this bucket. Without an account nobody even learns that.
    const loadSpeech = (path: string, as: string) =>
      Effect.promise(async () => {
        const answer = await fetch(url + path, { headers: { authorization: `Bearer ${as}` } })
        await answer.arrayBuffer()
        return answer.status
      })
    expect(yield* loadSpeech(speechPath(SPEECH_VOICES), "made-up")).toBe(401)
    expect(yield* loadSpeech(speechPath(SPEECH_VOICES), token)).toBe(404)

    yield* client.SaveProfile({ change: { hereFor: "date", line: "Tea or coffee?" } })
    expect(yield* client.FinishProfile()).toMatchObject({ hasProfile: true })
    // What is stored stays, also while it waits. The same one may come again.
    yield* client.DecideMyPhoto({ id: PhotoId.make(photo.id), state: "checking" })
    expect((yield* send(pictureOf(5), photo.id)).status).toBe(422)
    expect((yield* send(pictureOf(900_000), photo.id)).status).toBe(200)
    expect((yield* load).body.equals(loaded.body)).toBe(true)
    const refused = yield* client.DecideMyPhoto({ id: PhotoId.make(photo.id), state: "refused" })
    expect(refused).toMatchObject({ photos: [{ state: "refused" }] })
    yield* client.DeleteAccount()
    expect((yield* load).status).toBe(404)
  }).pipe(Effect.scoped),
)

test(
  "a video is stored and loaded in parts, and gone with the account",
  Effect.gen(function* () {
    const url = (yield* stack).url as string
    const { token, client } = yield* signUp(url, "Ania")
    const send = (body: Uint8Array<ArrayBuffer>) =>
      Effect.promise(() =>
        fetch(`${url}${videoUploadPath(randomUUID(), "aboutMe", TEST_BLUR)}`, {
          method: "PUT",
          headers: { authorization: `Bearer ${token}` },
          body,
        }),
      )
    const response = yield* send(longVideo())
    expect(response.status).toBe(200)
    const video = Schema.decodeUnknownSync(Video)(yield* Effect.promise(() => response.json()))
    expect(video).toMatchObject({
      ...{ state: "shown", topic: "aboutMe", seconds: 8, blur: TEST_BLUR },
    })
    expect((yield* client.GetMyProfile()).video?.id).toBe(video.id)

    const load = (range?: string) =>
      Effect.promise(async () => {
        const loaded = await fetch(`${url}${video.path}`, { headers: range ? { range } : {} })
        return {
          status: loaded.status,
          range: loaded.headers.get("content-range"),
          body: Buffer.from(await loaded.arrayBuffer()),
        }
      })
    const { length } = longVideo()
    const whole = yield* load()
    expect(whole.status).toBe(200)
    expect(whole.body.length).toBe(length)
    const part = yield* load("bytes=999999-3000000")
    expect(part).toMatchObject({ status: 206, range: `bytes 999999-3000000/${length}` })
    expect(part.body.equals(whole.body.subarray(999_999, 3_000_001))).toBe(true)
    expect((yield* load(`bytes=${length}-`)).status).toBe(416)

    expect((yield* send(testJpeg())).status).toBe(422)
    yield* client.DeleteAccount()
    expect((yield* load()).status).toBe(404)
  }).pipe(Effect.scoped),
  60_000,
)
