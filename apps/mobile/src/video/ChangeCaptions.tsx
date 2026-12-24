import type { Caption, Video } from "@tact/api"
import { Modal } from "react-native"
import { SafeAreaProvider } from "react-native-safe-area-context"
import { SERVER_URL } from "../server.ts"
import { CaptionScreen } from "./CaptionScreen.tsx"

/** The captions of a video that is on the profile already. They are saved on the way out. */
export function ChangeCaptions({
  video,
  onSave,
  onClose,
}: {
  video: Video
  onSave: (captions: ReadonlyArray<Caption>) => Promise<boolean>
  onClose: () => void
}) {
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <CaptionScreen
          uri={`${SERVER_URL}${video.path}`}
          seconds={video.seconds}
          captions={video.captions}
          waiting={false}
          sent={0}
          problem={null}
          onSave={onSave}
          onBack={onClose}
        />
      </SafeAreaProvider>
    </Modal>
  )
}
