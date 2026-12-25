import { useRouter } from "expo-router"
import { View } from "react-native"
import Animated from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useAway } from "../offline/useReach.ts"
import { useTexts } from "../texts/useTexts.ts"
import { PictureButton } from "../ui/icons.tsx"
import { Breathing, SlowNote, TextBar, useSlow } from "../ui/Loading.tsx"
import { Nobody } from "../ui/Person.tsx"
import { Scene } from "../ui/Scene.tsx"
import { BACK_LEFT, BACK_TOP } from "../ui/space.ts"
import { On, useSurface } from "../ui/surface.tsx"
import { LATE } from "../ui/WhileLoading.tsx"
import { FirstPage, useFirstPage } from "./FirstPage.tsx"

/** Stands where the first person will be, before we know who that is, or when we can't. */
export function LoadingFeed({
  width,
  height,
  failed,
  onAgain,
  onFilters,
  onBack,
}: {
  width: number
  height: number
  failed: boolean
  onAgain: () => void
  /** Null for as long as we don't know the filters. */
  onFilters: (() => void) | null
  /** For a profile that is a screen of its own. */
  onBack?: () => void
}) {
  const texts = useTexts()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { slow, startOver } = useSlow(!failed)
  const away = useAway()
  const waits = !slow && !failed && away === null
  const page = useFirstPage(height)
  return (
    <On surface="brick">
      <Animated.View
        // Like the shapes on it, only when it takes long enough to be seen.
        entering={LATE}
        accessible={waits}
        accessibilityLabel={texts.loading.now}
        accessibilityState={{ busy: true }}
        style={{ width, height, overflow: "hidden" }}
      >
        <FirstPage
          page={page}
          picture={
            <>
              <Scene name="river" />
              <View style={{ flex: 1, alignItems: "center", justifyContent: "flex-end" }}>
                <Breathing style={{ width: "82%", height: "76%" }}>
                  <Nobody color="rgba(251,246,234,0.72)" />
                </Breathing>
              </View>
            </>
          }
          buttons={waits}
        >
          {waits ? (
            <>
              <TextBar width="94%" height={26} style={{ marginTop: 5 }} />
              <TextBar width="66%" height={26} after={150} style={{ marginTop: 10 }} />
              <View style={{ flexDirection: "row", gap: 12, marginTop: 19 }}>
                <TextBar width={54} height={54} after={300} />
                <View style={{ justifyContent: "center", gap: 10 }}>
                  <TextBar width={170} after={300} />
                  <TextBar width={110} after={450} />
                </View>
              </View>
            </>
          ) : (
            <SlowNote
              failed={failed}
              onChats={onBack ? undefined : () => router.navigate("/chats")}
              onAgain={() => {
                startOver()
                onAgain()
              }}
            />
          )}
        </FirstPage>
        {waits && !onBack && (
          <View
            style={{
              position: "absolute",
              bottom: 24,
              left: 0,
              right: 0,
              flexDirection: "row",
              justifyContent: "center",
              gap: 18,
            }}
          >
            <Place after={300} />
            <Place after={450} />
          </View>
        )}
      </Animated.View>
      <View style={{ position: "absolute", top: insets.top + BACK_TOP, left: BACK_LEFT }}>
        {onBack && <PictureButton icon="back" label={texts.common.back} onPress={onBack} />}
        {onFilters && (
          <PictureButton icon="filter" label={texts.filters.open} onPress={onFilters} />
        )}
      </View>
    </On>
  )
}

/** Where a round button will be. */
const Place = ({ after }: { after: number }) => {
  const { tile } = useSurface()
  return (
    <Breathing
      after={after}
      style={{ width: 62, height: 62, borderRadius: 31, backgroundColor: tile }}
    />
  )
}
