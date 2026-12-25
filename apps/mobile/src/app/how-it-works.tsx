import { useRouter } from "expo-router"
import { WelcomePages } from "../signup/WelcomePages.tsx"
import { useTexts } from "../texts/useTexts.ts"

/** The pages from the first launch, opened from the settings. */
export default function HowItWorks() {
  const router = useRouter()
  const texts = useTexts()
  const close = () => (router.canGoBack() ? router.back() : router.replace("/settings"))
  return (
    <WelcomePages leave={texts.common.back} end={texts.pages.close} onBack={close} onDone={close} />
  )
}
