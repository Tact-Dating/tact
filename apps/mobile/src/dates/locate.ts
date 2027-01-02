import * as Location from "expo-location"
import * as TaskManager from "expo-task-manager"
import { Platform } from "react-native"
import { notice } from "../errors/notice.ts"
import { textsOf } from "../texts/languages.ts"
import { languageNow } from "../texts/useTexts.ts"
import { colors } from "../ui/theme.ts"

const TASK = "tact-arrival"

type Found = (found: Location.LocationObject) => void
const waiting = new Set<Found>()

const tell: Found = (found) => {
  for (const each of [...waiting]) each(found)
}

/**
 * It can take hours, so it has to be easy on the battery. iPhones look only roughly until the place
 * is close. Android can't change that while the phone is locked, but it can rest between two looks.
 */
let closely = Platform.OS !== "ios"
const how = () => ({
  accuracy: closely ? Location.Accuracy.High : Location.Accuracy.Balanced,
  timeInterval: 30_000,
  mayShowUserSettingsDialog: false,
})

/** Only while the app is on the screen: in a browser, or when the phone refuses the rest. */
let onScreen: Location.LocationSubscription | null = null

const goesOn = Platform.OS !== "web"

const start = async () => {
  if (waiting.size === 0) return
  if (goesOn) {
    const { title, text } = textsOf[languageNow()].dates.watching
    try {
      await Location.startLocationUpdatesAsync(TASK, {
        ...how(),
        activityType: Location.ActivityType.OtherNavigation,
        pausesUpdatesAutomatically: false,
        // Both phones show that Tact looks.
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: title,
          notificationBody: text,
          notificationColor: colors.pine,
          killServiceOnDestroy: true,
        },
      })
      return
    } catch (error) {
      notice("Can't notice an arrival in the background", error)
    }
  }
  onScreen ??= await Location.watchPositionAsync(how(), tell)
}

const stop = async () => {
  if (waiting.size > 0) return
  onScreen?.remove()
  onScreen = null
  closely = Platform.OS !== "ios"
  if (goesOn && (await Location.hasStartedLocationUpdatesAsync(TASK))) {
    await Location.stopLocationUpdatesAsync(TASK)
  }
}

/** One after the other, so that an old stop never ends a new start. */
let last: Promise<void> = Promise.resolve()
const next = (step: () => Promise<void>) => {
  last = last.then(step).catch((error) => notice("Can't look where the phone is", error))
}

if (goesOn) {
  TaskManager.defineTask<{ locations?: ReadonlyArray<Location.LocationObject> }>(
    TASK,
    async ({ data }) => {
      // The phone can go on with it after it closed the app.
      if (waiting.size === 0) return next(stop)
      const found = data?.locations?.at(-1)
      if (found !== undefined) tell(found)
    },
  )
}

/**
 * Looks where the phone is until it is told to stop, also while the phone is locked. That works
 * only if it begins while the app is open. Nothing of it is stored or sent.
 */
export const locate = (found: Found) => {
  waiting.add(found)
  next(start)
  return () => {
    waiting.delete(found)
    next(stop)
  }
}

/** They are almost there. */
export const lookClosely = () => {
  if (closely) return
  closely = true
  next(start)
}

/** Tries once more, for when the app was not open before. */
export const locateAgain = () => next(start)
