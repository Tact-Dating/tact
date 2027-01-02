import { describe, expect, it } from "vitest"
import { endSession, openSession } from "../src/session.ts"
import worker from "../src/worker.ts"

const API = { fetch: async () => new Response("the server") }
const proofOf = (claims: object) =>
  `head.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sign`

/** Cloudflare Access with our Worker behind it. It forgets a browser once its cookie is gone. */
const access = (options: { readonly keepsCookie?: boolean } = {}) => {
  let isIn = true
  return async (method: "GET" | "POST") => {
    // A redirect that isn't followed looks like this in a browser.
    if (!isIn) return { type: "opaqueredirect", status: 0 } as Response
    const response = await worker.fetch(
      new Request("https://page.test/session", {
        method,
        headers: { "cf-access-jwt-assertion": proofOf({ iat: 1234, email: "ola@example.com" }) },
      }),
      { API },
    )
    const cookie = response.headers.get("set-cookie")
    if (cookie?.startsWith("CF_Authorization=;") && !options.keepsCookie) isIn = false
    return response
  }
}

describe("the lock of the page", () => {
  it("ends the sign-in, and only says so when Cloudflare asks again", async () => {
    const call = access()
    expect(await openSession(call)).toBe("1234")
    expect(await endSession(call)).toBe(true)
    expect(await openSession(call)).toBe(null)
    expect(await endSession(call)).toBe(true)
  })

  it("notices when the sign-in is still open", async () => {
    expect(await endSession(access({ keepsCookie: true }))).toBe(false)
  })

  it("has no sign-in to name when Access is missing", async () => {
    const response = await worker.fetch(new Request("https://page.test/session"), { API })
    expect(await response.text()).toBe("")
  })
})
