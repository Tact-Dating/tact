import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import { Breathing, TextBar } from "../ui/Loading.tsx"
import { type Progress, Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { surfaces } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"
import type { Loaded } from "../useLoaded.ts"
import { PhotoGrid } from "./PhotoGrid.tsx"

const nothing = () => {}

/** The color of a tile on this paper. */
const PLACE = surfaces.pine.tile

/** Instead of a part of the own profile, while it loads or when it can't. */
export function NotLoaded({
  loaded,
  photos,
  progress,
  onBack,
}: {
  loaded: Loaded<unknown>
  /** It will be the screen with the photos. */
  photos: boolean
  progress?: Progress
  onBack?: () => void
}) {
  const texts = useTexts()
  const place = { borderRadius: 4, backgroundColor: PLACE }
  return (
    <Screen progress={progress} onBack={onBack}>
      <View>
        {photos && (
          <Text look="title" accessibilityRole="header" style={{ marginBottom: 24 }}>
            {texts.photos.title}
          </Text>
        )}
        <WhileLoading loaded={loaded}>
          {photos ? (
            <PhotoGrid
              ids={NO_IDS}
              photo={() => null}
              empty={(at) => <Breathing after={at * 120} style={[{ flex: 1 }, place]} />}
              onOrder={nothing}
            />
          ) : (
            <View style={{ gap: 14 }}>
              <TextBar width="80%" height={28} style={{ marginTop: 6, marginBottom: 18 }} />
              {[0, 1, 2].map((at) => (
                <Breathing key={at} after={at * 150} style={[{ height: 64 }, place]} />
              ))}
            </View>
          )}
        </WhileLoading>
      </View>
    </Screen>
  )
}

const NO_IDS = [] as const
