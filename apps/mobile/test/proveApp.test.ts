import { afterEach, expect, it, vi } from "vitest"
import { type Attest, proveApp } from "../src/face/proveApp.ts"

const attest: Attest = {
  isSupported: true,
  generateKeyAsync: async () => "key",
  attestKeyAsync: async (key, code) => `${key} for ${code}`,
}

afterEach(() => void vi.useRealTimers())

it("lets Apple sign the code of the check", async () => {
  expect(await proveApp("code", attest)).toEqual({
    _tag: "AppAttest",
    key: "key",
    attestation: "key for code",
  })
})

it("says why there is no proof, and never fails", async () => {
  const refused = Object.assign(new Error("No"), { code: "ERR_APP_INTEGRITY_INVALID_INPUT" })
  const why = async (over: Partial<Attest> | null) =>
    proveApp("code", over && { ...attest, ...over })
  expect(await why(null)).toEqual({ _tag: "None", why: "not an iPhone" })
  expect(await why({ isSupported: false })).toEqual({ _tag: "None", why: "not supported" })
  expect(await why({ generateKeyAsync: () => Promise.reject(refused) })).toEqual({
    _tag: "None",
    why: refused.code,
  })
  expect(await why({ attestKeyAsync: () => Promise.reject("?") })).toEqual({
    _tag: "None",
    why: "unknown",
  })
})

it("doesn't wait forever for Apple", async () => {
  vi.useFakeTimers()
  const proof = proveApp("code", { ...attest, attestKeyAsync: () => new Promise(() => {}) })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(await proof).toEqual({ _tag: "None", why: "too slow" })
})
