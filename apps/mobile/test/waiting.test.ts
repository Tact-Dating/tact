import type { AppError } from "@tact/api"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { type Allowed, makeWaiting, SEND_AFTER } from "../src/errors/waiting.ts"

const error = (what: string): AppError => ({
  what,
  kind: "Error",
  code: null,
  message: null,
  frames: [],
  screen: "(tabs)",
  version: "0.1.0",
  build: "",
  platform: "ios",
  system: "27.2",
})

const start = (allowed: Allowed, file: string | null = null) => {
  const phone = { allowed, file, online: true, sent: [] as Array<string> }
  const open = () =>
    makeWaiting({
      allowed: () => phone.allowed,
      allow: (next) => {
        phone.allowed = next
      },
      read: () => phone.file,
      write: (text) => {
        phone.file = text
      },
      send: async (errors) => {
        if (phone.online) phone.sent.push(...errors.map(({ what }) => what))
        return phone.online
      },
    })
  return { phone, open }
}

describe("errors on the phone", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it("are neither written down nor sent before a yes", async () => {
    const { phone, open } = start(null)
    const reports = open()
    expect(reports.asks()).toBe(false)
    reports.add(error("First"))
    await reports.sendNow()
    await vi.advanceTimersByTimeAsync(SEND_AFTER * 2)
    expect(reports.asks()).toBe(true)
    expect(phone).toMatchObject({ file: null, sent: [] })
    reports.answer("yes")
    await vi.advanceTimersByTimeAsync(0)
    expect(phone).toMatchObject({ file: null, sent: ["First"], allowed: "yes" })
  })

  it("are forgotten after a no, which is never asked again", async () => {
    const { phone, open } = start(null)
    const reports = open()
    reports.add(error("First"))
    reports.answer("no")
    reports.add(error("Second"))
    await vi.advanceTimersByTimeAsync(SEND_AFTER)
    expect(reports.asks()).toBe(false)
    expect(open().asks()).toBe(false)
    expect(phone).toMatchObject({ file: null, sent: [] })
  })

  it("wait for the server, also while the app is closed", async () => {
    const { phone, open } = start("yes")
    phone.online = false
    const before = open()
    before.add(error("First"))
    expect(phone.file).toContain("First")
    await vi.advanceTimersByTimeAsync(SEND_AFTER)
    expect(phone.file).toContain("First")
    phone.online = true
    await open().sendNow()
    expect(phone).toMatchObject({ file: null, sent: ["First"] })
  })

  it("count once each time that the app is opened", async () => {
    const { phone, open } = start("yes")
    const reports = open()
    reports.add(error("First"))
    reports.add({ ...error("First"), screen: "settings" })
    await vi.advanceTimersByTimeAsync(SEND_AFTER)
    reports.add(error("First"))
    await vi.advanceTimersByTimeAsync(SEND_AFTER)
    expect(phone.sent).toEqual(["First"])
  })

  it("go when someone turns it off or signs out", () => {
    for (const next of ["no", null] as const) {
      const { phone, open } = start("yes")
      const reports = open()
      reports.add(error("First"))
      reports.answer(next)
      expect(phone).toMatchObject({ file: null, allowed: next })
      expect(reports.asks()).toBe(false)
    }
  })

  it("survive a file that can't be read", () => {
    const { open } = start("yes", "nonsense")
    expect(() => open().add(error("First"))).not.toThrow()
  })
})
