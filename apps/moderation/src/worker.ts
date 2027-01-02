/** What this Worker needs of the server's. */
interface Env {
  readonly API: { readonly fetch: (request: Request) => Promise<Response> }
}

/** What Cloudflare Access calls its cookie for this page. */
const ACCESS_COOKIE = "CF_Authorization"

/**
 * Names the sign-in, so that the page can tell a new one from the one it was left with. Access has
 * checked the proof already, and this is no key to anything.
 */
const sessionOf = (request: Request) => {
  const claims = request.headers.get("cf-access-jwt-assertion")?.split(".")[1]
  if (claims === undefined) return ""
  const { iat } = JSON.parse(atob(claims.replaceAll("-", "+").replaceAll("_", "/")))
  return String(iat)
}

/**
 * Signing out at Access would also end the moderator's sign-ins to other pages of the team. So
 * only this page's cookie goes, and Access asks for a face or a finger before it gives a new one.
 */
const session = (request: Request) => {
  const headers = { "cache-control": "no-store" }
  if (request.method === "GET") return new Response(sessionOf(request), { headers })
  if (request.method !== "POST") return new Response(null, { status: 405, headers })
  return new Response(null, {
    status: 204,
    headers: {
      ...headers,
      "set-cookie": `${ACCESS_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=None`,
    },
  })
}

/**
 * Passes the page's calls and pictures on to the server, so the page has one address and
 * one door in front of it. Everything else is a file of the page and never gets here.
 */
export default {
  fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url)
    // SESSION in session.ts.
    if (pathname === "/session") return session(request)
    // Effect's client puts a slash at the end.
    if (pathname.replace(/\/$/, "") === "/moderation/rpc") {
      // MODERATION_HOST in @tact/api/moderation, which would bring all of Effect along.
      return env.API.fetch(new Request("https://moderation.invalid/moderation/rpc", request))
    }
    const isFile =
      request.method === "GET" &&
      /^\/(photos|videos|chats\/[^/]+\/(photos|clips)|kept\/[^/]+)\/[^/]+$/.test(pathname)
    return isFile ? env.API.fetch(request) : new Response(null, { status: 404 })
  },
}
