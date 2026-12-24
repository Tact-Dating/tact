import type { Provider } from "@tact/api"
import { TEST_PROVIDER_PATH } from "@tact/api/dev"
import { SERVER_URL } from "../server.ts"

/** The development server's stand-in for Google's and Apple's sign-in page. */
export const testPage = (provider: Provider) =>
  `${SERVER_URL}${TEST_PROVIDER_PATH}?provider=${provider}`
