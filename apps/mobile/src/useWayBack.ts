import { type Href, useRouter } from "expo-router"

/** Back to where they came from, or to `home` when the app opened right here. */
export const useWayBack = (home: Href) => {
  const router = useRouter()
  return () => (router.canGoBack() ? router.back() : router.replace(home))
}
