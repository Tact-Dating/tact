import type { ChatPhoto, Photo } from "@tact/api"
import { Image, type ImageProps } from "expo-image"
import { type ReactNode, useCallback, useRef, useState } from "react"
import { Platform, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native"
import { WaitsNote } from "../offline/Notes.tsx"
import { useAway, useOnBack } from "../offline/useReach.ts"
import { SERVER_URL } from "../server.ts"
import { useTexts } from "../texts/useTexts.ts"
import { colors } from "./theme.ts"

/** Not for one that was there already, so nothing flickers on the way back. */
const APPEAR = { duration: 280, effect: "cross-dissolve", skipOnCacheHit: "all" } as const

/**
 * The address changes every day, but the picture behind it never does. So the phone knows
 * it by the part that stays, and doesn't load and store it again.
 */
const sourceOf = ({ path }: Pick<Photo | ChatPhoto, "path">) => ({
  uri: `${SERVER_URL}${path}`,
  cacheKey: path.replace(/\?.*/, ""),
})

/**
 * A picture from our server. Until it is there, its own colors are, very blurred. The
 * place it stands in has to clip it.
 *
 * One that was just added here is shown from the phone, and the one from the server comes
 * over it. Keep the same view before and after sending. A new one starts empty, and flashes.
 */
export function PhotoView({
  photo,
  fit = "cover",
  faceFirst = false,
  hidden = false,
  blurring = 30,
  inMemory = false,
  local,
  priority = "normal",
  waits,
  label,
  style,
}: {
  /** Null while only this phone has it. */
  photo: Pick<Photo | ChatPhoto, "path" | "blur"> | null
  fit?: "cover" | "contain"
  /** For a place much wider than photos are: cuts more off the bottom than off the top. */
  faceFirst?: boolean
  /** Too revealing to show before someone asks for it. */
  hidden?: boolean
  /** How much `hidden` blurs. Small pictures need less. */
  blurring?: number
  /** The phone must not store a copy. */
  inMemory?: boolean
  /** The same picture on this phone, which is there at once. */
  local?: string | undefined
  priority?: NonNullable<ImageProps["priority"]>
  /** Stands over the blurred colors while the photo can't be loaded, like `PhotoWaits`. */
  waits?: ReactNode
  label?: string
  style?: StyleProp<ViewStyle>
}) {
  const { loaded, isMissing, image, onLoad, onError } = useLoads(photo?.path)
  const shared = {
    contentFit: fit,
    contentPosition: faceFirst ? { top: "20%", left: "50%" } : "center",
    blurRadius: hidden ? blurring : 0,
    cachePolicy: inMemory ? "memory" : "disk",
    priority,
    // Blurring leaves a lighter edge, which goes outside.
    style: { position: "absolute", inset: hidden ? -blurring * 1.3 : 0 },
  } as const
  const named = label === undefined ? { accessible: false } : { accessibilityLabel: label }
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { overflow: "hidden", backgroundColor: fit === "cover" ? colors.toCome : undefined },
        style,
      ]}
    >
      {local !== undefined && (
        <Image {...shared} {...(photo ? { accessible: false } : named)} source={{ uri: local }} />
      )}
      {photo && (
        <Image
          {...shared}
          {...named}
          ref={image}
          onLoad={onLoad}
          onError={onError}
          source={sourceOf(photo)}
          placeholder={
            local !== undefined || photo.blur === null ? null : { thumbhash: photo.blur }
          }
          placeholderContentFit={fit}
          transition={APPEAR}
        />
      )}
      {isMissing && !loaded && !hidden && waits}
    </View>
  )
}

/** Tries again by itself once the app gets through. It has to stay the same view for that. */
const useLoads = (path: string | undefined) => {
  const image = useRef<Image>(null)
  const failed = useRef(false)
  const away = useAway()
  const [loaded, setLoaded] = useState<string | null>(null)
  const again = useCallback(() => {
    if (!failed.current) return
    failed.current = false
    image.current?.reloadAsync().catch(() => undefined)
  }, [])
  useOnBack(again)
  return {
    image,
    loaded: loaded !== null && loaded === path?.replace(/\?.*/, ""),
    isMissing: away !== null && path !== undefined,
    onLoad: () => {
      failed.current = false
      setLoaded(path?.replace(/\?.*/, "") ?? null)
    },
    onError: () => {
      failed.current = true
    },
  }
}

/** Why a large photo isn't there, and when it comes. */
export function PhotoWaits() {
  const { offline } = useTexts()
  const away = useAway()
  if (away === null) return null
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        { alignItems: "center", justifyContent: "center", pointerEvents: "none" },
      ]}
    >
      <View
        style={{
          maxWidth: "80%",
          paddingVertical: 9,
          paddingHorizontal: 16,
          borderRadius: 18,
          backgroundColor: colors.label,
        }}
      >
        <WaitsNote strong text={offline.photo[away]} color={colors.white} />
      </View>
    </View>
  )
}

/** Loads pictures that someone will see soon. It doesn't matter when that fails. */
export const loadAhead = (photos: ReadonlyArray<Pick<Photo, "path">>) => {
  if (photos.length === 0) return
  for (const photo of photos) {
    // `prefetch` can't give them a name of their own.
    const { uri, ...named } = sourceOf(photo)
    const loading =
      Platform.OS === "web"
        ? Image.prefetch(uri)
        : Image.loadAsync({ uri, ...named }).then((picture) => picture.release())
    loading.catch(() => undefined)
  }
}

/** Empties what this phone keeps of the pictures it has shown. */
export const forgetPictures = () => {
  Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]).catch(() => undefined)
}
