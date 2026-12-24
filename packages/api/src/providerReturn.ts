/**
 * Google, and Apple on Android, open in the phone's browser. They send the
 * result to our server, and the server passes it on to the app.
 */
export const PROVIDER_RETURN_PATH = "/signin/return"

/** Where the released app waits for it. Nothing else may receive a login. */
export const APP_RETURN_URL = "tact://signin"

/** Goes to the provider and comes back unchanged. The app checks `secret`. */
export const makeState = (secret: string, returnUrl: string) => `${secret}.${returnUrl}`

export const returnUrlOf = (state: string) => state.slice(state.indexOf(".") + 1)
