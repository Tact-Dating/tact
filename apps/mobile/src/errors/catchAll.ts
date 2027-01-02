import { Platform } from "react-native"
import { keepError, reports } from "./notice.ts"

/*
 * Notices what nobody caught. Import it first, so that it is there before anything can go wrong.
 *
 * React Native gives every such error to `console.error`, also right before it closes the app:
 * those of its own handler, of drawing a screen, and of a finger on a button.
 */
const before = console.error
console.error = (...all: ReadonlyArray<unknown>) => {
  const error = all.find((each) => each instanceof Error)
  if (error !== undefined) keepError("Nobody caught this", error)
  before(...all)
}

/** Promises are another matter: outside of development React Native says nothing about them. */
const ofPromise = (error: unknown) => keepError("Nobody caught this from a promise", error)

interface Hermes {
  readonly enablePromiseRejectionTracker?: (options: {
    readonly allRejections: boolean
    readonly onUnhandled: (id: number, error: unknown) => void
  }) => void
}

if (Platform.OS === "web") {
  addEventListener("unhandledrejection", ({ reason }) => ofPromise(reason))
  addEventListener("error", ({ error }) => keepError("Nobody caught this", error))
} else if (!__DEV__) {
  const { HermesInternal: hermes } = globalThis as { readonly HermesInternal?: Hermes }
  hermes?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_, error) => ofPromise(error),
  })
}

// What closed the app the last time.
void reports.sendNow()
