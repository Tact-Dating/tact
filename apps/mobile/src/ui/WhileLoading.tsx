import type { ReactNode } from "react"
import { View } from "react-native"
import { useTexts } from "../texts/useTexts.ts"
import type { Loaded } from "../useLoaded.ts"
import { SlowNote, useSlow } from "./Loading.tsx"

/**
 * In the place of something that is not there yet. The children show its shape. After a
 * while a note says that the connection is slow, and it comes alone when loading failed.
 */
export function WhileLoading({
  loaded: { failed, again },
  children,
}: {
  loaded: Pick<Loaded<unknown>, "failed" | "again">
  children?: ReactNode
}) {
  const texts = useTexts()
  const { slow, startOver } = useSlow(!failed)
  return (
    <>
      {!failed && children !== undefined && (
        <View accessible accessibilityLabel={texts.loading.now} accessibilityState={{ busy: true }}>
          {children}
        </View>
      )}
      {(slow || failed) && (
        <View style={{ marginVertical: 24 }}>
          <SlowNote
            failed={failed}
            onAgain={() => {
              startOver()
              again()
            }}
          />
        </View>
      )}
    </>
  )
}
