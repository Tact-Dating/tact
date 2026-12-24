import type { Provider } from "@tact/api"

const PAGES = {
  google: {
    url: "https://accounts.google.com/o/oauth2/v2/auth",
    // Without this Google silently takes the account that is signed in already.
    more: { response_type: "id_token", scope: "openid email", prompt: "select_account" },
  },
  apple: {
    url: "https://appleid.apple.com/auth/authorize",
    more: { response_type: "code id_token", scope: "email" },
  },
}

/** The address of Google's or Apple's sign-in page. The answer goes to our server. */
export const signInPage = (
  provider: Provider,
  options: {
    /** Another page that takes the same questions. */
    readonly page: string | undefined
    readonly clientId: string
    readonly returnTo: string
    readonly nonce: string
    readonly state: string
  },
) => {
  const { url, more } = PAGES[provider]
  const page = new URL(options.page ?? url)
  const questions = {
    ...more,
    client_id: options.clientId,
    redirect_uri: options.returnTo,
    response_mode: "form_post",
    nonce: options.nonce,
    state: options.state,
  }
  for (const [name, value] of Object.entries(questions)) page.searchParams.set(name, value)
  return page.toString()
}

const CANCELLED = ["access_denied", "user_cancelled_authorize"]

/** The token our server passed on. Null when the person cancelled there. */
export const readReturn = (url: string, state: string): string | null => {
  const answer = new URLSearchParams(url.slice(url.indexOf("#") + 1))
  if (answer.get("state") !== state) throw new Error("This answer belongs to another try")
  const idToken = answer.get("id_token")
  if (idToken) return idToken
  const error = answer.get("error") ?? ""
  if (CANCELLED.includes(error)) return null
  throw new Error(`The sign-in page failed: ${error}`)
}
