import type { Caption, Video } from "@tact/api"
import { Modal } from "react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { CaptionScreen } from "./CaptionScreen.tsx"

/** The captions of a video that is on the profile already. */
export function ChangeCaptions({
  video,
  onSave,
  onClose,
}: {
  video: Video
  onSave: (captions: ReadonlyArray<Caption>) => void
  onClose: () => void
}) {
  const texts = useTexts()
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <CaptionScreen
          uri={`${SERVER_URL}${video.path}`}
          seconds={video.seconds}
          captions={video.captions}
          action={texts.steps.save}
          waiting={false}
          sent={0}
          problem={null}
          onSave={(captions) => {
            onSave(captions)
            onClose()
          }}
          onBack={onClose}
        />
      </SafeAreaProvider>
    </Modal>
  )
}
