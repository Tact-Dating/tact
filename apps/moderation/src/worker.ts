/** What this Worker needs of the server's. */
interface Env {
  readonly API: { readonly fetch: (request: Request) => Promise<Response> }
}

/**
 * Passes the page's calls and pictures on to the server, so the page has one address and
 * one door in front of it. Everything else is a file of the page and never gets here.
 */
export default {
  fetch(request: Request, env: Env) {
    const { pathname } = new URL(request.url)
    if (pathname === "/moderation/rpc") {
      // MODERATION_HOST in @tact/api/moderation, which would bring all of Effect along.
      return env.API.fetch(new Request(`https://moderation.invalid${pathname}`, request))
    }
    const isFile =
      request.method === "GET" &&
      /^\/(photos|videos|chats\/[^/]+\/(photos|clips)|kept-chats\/[^/]+)\/[^/]+$/.test(pathname)
    return isFile ? env.API.fetch(request) : new Response(null, { status: 404 })
  },
}
