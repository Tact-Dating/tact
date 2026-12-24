import type { Photo } from "@tact/api"
import { View } from "react-native"
import { PhotoView } from "./PhotoView.tsx"
import { DrawnPortrait, Portrait } from "./Portrait.tsx"
import { colors } from "./theme.ts"

const SIZE = { width: 176, height: 224 } as const

/** Someone's main photo in a ring, or the drawing when there is none. */
export function OvalPhoto({
  photo,
  hidden = false,
  loading = false,
  label,
}: {
  photo: Photo | null | undefined
  hidden?: boolean
  /** We don't know yet whether there is a photo. */
  loading?: boolean
  label: string
}) {
  const oval = photo || loading
  return (
    <View
      style={{
        alignSelf: "center",
        padding: 6,
        borderWidth: 2,
        borderColor: colors.ring,
        borderRadius: oval ? "50%" : 100,
      }}
    >
      {oval ? (
        <View
          style={{
            ...SIZE,
            borderRadius: "50%",
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.deepBurgundy,
          }}
        >
          {photo ? (
            <PhotoView photo={photo} hidden={hidden} label={label} />
          ) : (
            <DrawnPortrait width={SIZE.width * 0.86} />
          )}
        </View>
      ) : (
        <Portrait size={SIZE.width} />
      )}
    </View>
  )
}
