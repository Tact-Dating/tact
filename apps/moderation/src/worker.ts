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
    const isKnown =
      pathname === "/moderation/rpc" ||
      (request.method === "GET" && /^\/(photos|videos)\//.test(pathname))
    return isKnown ? env.API.fetch(request) : new Response(null, { status: 404 })
  },
}
