import {
  APP_RETURN_URL,
  makeState,
  PROVIDER_RETURN_PATH,
  type Provider,
  type ProviderProof,
} from "@tact/api"
import * as AppleAuthentication from "expo-apple-authentication"
import * as Crypto from "expo-crypto"
import * as Linking from "expo-linking"
import * as WebBrowser from "expo-web-browser"
import { Platform } from "react-native"
import { SERVER_URL } from "../server.ts"
import { readReturn, signInPage } from "./signInPage.ts"

/** Public ids of our apps at Google and Apple. Not secrets. */
const clientIds = {
  google: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
  apple: process.env.EXPO_PUBLIC_APPLE_SERVICES_ID,
}

const testPage: ((provider: Provider) => string) | null =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_TOOLS === "yes"
    ? require("../dev/testProvider.ts").testPage
    : null

/** On an iPhone, Apple's own sheet asks. Everything else opens in the browser. */
const isNativeApple = (provider: Provider) =>
  provider === "apple" && Platform.OS === "ios" && testPage === null

const isReady = (provider: Provider) =>
  Boolean(clientIds[provider]) || isNativeApple(provider) || testPage !== null

/** The ones that work in this build. */
export const providers = (["apple", "google"] as const).filter(isReady)

const wasCancelled = (error: unknown) =>
  error instanceof Error && "code" in error && error.code === "ERR_REQUEST_CANCELED"

const askApple = async (nonce: string) => {
  try {
    const { identityToken } = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce,
    })
    return identityToken
  } catch (error) {
    if (wasCancelled(error)) return null
    throw error
  }
}

const askInBrowser = async (provider: Provider, nonce: string) => {
  // Expo Go and browsers can't open "tact://", so development uses its own address.
  const returnUrl = __DEV__ ? Linking.createURL("signin") : APP_RETURN_URL
  const state = makeState(Crypto.randomUUID(), returnUrl)
  const clientId = clientIds[provider]
  const page = signInPage(provider, {
    page: clientId ? undefined : testPage?.(provider),
    clientId: clientId ?? "test",
    returnTo: SERVER_URL + PROVIDER_RETURN_PATH,
    nonce,
    state,
  })
  const result = await WebBrowser.openAuthSessionAsync(page, returnUrl)
  return result.type === "success" ? readReturn(result.url, state) : null
}

/**
 * Asks Google or Apple who this is. Null when the person changed their mind.
 * Only the hash of the nonce goes there. The nonce itself goes to our server,
 * which then knows that the answer was made for this phone and this try.
 */
export const askProvider = async (provider: Provider): Promise<ProviderProof | null> => {
  const nonce = Crypto.randomUUID() + Crypto.randomUUID()
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce)
  const idToken = isNativeApple(provider)
    ? await askApple(hashed)
    : await askInBrowser(provider, hashed)
  return idToken === null ? null : { _tag: "Provider", provider, idToken, nonce }
}
