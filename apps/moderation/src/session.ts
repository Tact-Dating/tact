/** The Worker answers this. It names the sign-in that is open now, and ends it. */
export const SESSION = "/session"

type Send = (method: "GET" | "POST") => Promise<Response>

const send: Send = (method) =>
  // Without a sign-in, Cloudflare sends us to its login page. We only need to see that it does.
  // "keepalive" lets the call finish although the page is being left.
  fetch(SESSION, { method, redirect: "manual", keepalive: true, cache: "no-store" })

const isOver = (response: Response) =>
  response.type === "opaqueredirect" || response.status === 401 || response.status === 403

/** Which sign-in is open. Null when none is, and empty when Cloudflare Access is missing. */
export const openSession = async (call: Send = send) => {
  const response = await call("GET")
  if (isOver(response)) return null
  if (!response.ok) throw new Error(`The session answered ${response.status}`)
  return response.text()
}

/**
 * Ends it for this page only, so that Cloudflare asks for a face or a finger again. True once
 * Cloudflare really lets nobody in any more.
 */
export const endSession = async (call: Send = send) => {
  if (isOver(await call("POST"))) return true
  return isOver(await call("GET"))
}
