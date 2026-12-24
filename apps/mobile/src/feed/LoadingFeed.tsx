import { View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useTexts } from "../texts/useTexts.ts"
import { BackButton, FilterButton } from "../ui/icons.tsx"
import { SlowNote, TextBar, useSlow } from "../ui/Loading.tsx"
import { DrawnPortrait } from "../ui/Portrait.tsx"
import { Shade } from "../ui/Shade.tsx"
import { colors } from "../ui/theme.ts"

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
  const insets = useSafeAreaInsets()
  const { slow, startOver } = useSlow(!failed)
  return (
    <View style={{ width, height, overflow: "hidden", backgroundColor: colors.deepBurgundy }}>
      <View
        accessible={!slow && !failed}
        accessibilityLabel={texts.loading.now}
        accessibilityState={{ busy: true }}
        style={{
          position: "absolute",
          inset: 0,
          alignItems: "center",
          justifyContent: "center",
          paddingBottom: height * 0.18,
        }}
      >
        <DrawnPortrait width={Math.min(width * 0.8, height * 0.42)} />
      </View>
      <Shade edge="bottom" height={430} />
      <View style={{ position: "absolute", left: 22, right: 22, bottom: 14 }}>
        {slow || failed ? (
          <SlowNote
            failed={failed}
            onAgain={() => {
              startOver()
              onAgain()
            }}
          />
        ) : (
          <>
            <TextBar onPhoto width={300} height={26} />
            <TextBar onPhoto width={220} height={26} after={150} style={{ marginTop: 12 }} />
            <View style={{ minHeight: 58, justifyContent: "center", gap: 10, marginTop: 16 }}>
              <TextBar onPhoto width={150} after={300} />
              <TextBar onPhoto width={110} after={450} />
            </View>
          </>
        )}
      </View>
      {onBack && (
        <View style={{ position: "absolute", top: insets.top + 8, left: 24 }}>
          <BackButton label={texts.common.back} onPress={onBack} />
        </View>
      )}
      {onFilters && (
        <View style={{ position: "absolute", top: insets.top + 8, left: 24 }}>
          <FilterButton label={texts.filters.open} onPress={onFilters} />
        </View>
      )}
    </View>
  )
}
