import type { LoginKind } from "@tact/api"
import { Pressable, View } from "react-native"
import Svg, { Path } from "react-native-svg"
import { colors } from "./theme.ts"

const GOOGLE = [
  [
    "#EA4335",
    "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z",
  ],
  [
    "#4285F4",
    "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z",
  ],
  [
    "#FBBC05",
    "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z",
  ],
  [
    "#34A853",
    "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z",
  ],
] as const

const APPLE =
  "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.040.027-3.910 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.090 1.013 1.454 2.208 3.090 3.792 3.039 1.520-.065 2.090-.987 3.935-.987 1.831 0 2.350.987 3.960.948 1.637-.026 2.676-1.480 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.220-4.857-.026-3.040 2.480-4.494 2.597-4.559-1.429-2.090-3.623-2.324-4.390-2.376-2-.156-3.675 1.090-4.610 1.090zM15.530 3.830c.843-1.012 1.400-2.427 1.245-3.830-1.207.052-2.662.805-3.532 1.818-.780.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"

const PHONE =
  "M7.500 2.500h9a1.500 1.500 0 0 1 1.500 1.500v16a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 20V4a1.500 1.500 0 0 1 1.500-1.500z M10.500 18.500h3"

export function LoginIcon({ kind, color = colors.text }: { kind: LoginKind; color?: string }) {
  if (kind === "google") {
    return (
      <Svg width={22} height={22} viewBox="0 0 48 48">
        {GOOGLE.map(([color, path]) => (
          <Path key={color} d={path} fill={color} />
        ))}
      </Svg>
    )
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {kind === "apple" ? (
        <Path d={APPLE} fill={color} />
      ) : (
        <Path d={PHONE} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      )}
    </Svg>
  )
}

const COG =
  "M19.1 10.0 L21.9 10.3 L21.9 13.7 L19.1 14.0 L18.4 15.6 L20.2 17.8 L17.8 20.2 L15.6 18.4 L14.0 19.1 L13.7 21.9 L10.3 21.9 L10.0 19.1 L8.4 18.4 L6.2 20.2 L3.8 17.8 L5.6 15.6 L4.9 14.0 L2.1 13.7 L2.1 10.3 L4.9 10.0 L5.6 8.4 L3.8 6.2 L6.2 3.8 L8.4 5.6 L10.0 4.9 L10.3 2.1 L13.7 2.1 L14.0 4.9 L15.6 5.6 L17.8 3.8 L20.2 6.2 L18.4 8.4 Z M12 8.8 a3.200 3.200 0 1 0 0 6.400 a3.200 3.200 0 1 0 0 -6.400 Z"

const Line = ({
  d,
  color = colors.text,
  size = 24,
  width = 1.8,
}: {
  d: string
  color?: string
  size?: number
  width?: number
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
    <Path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
)

interface IconButtonProps {
  readonly label: string
  readonly onPress: () => void
  readonly color?: string
}

function IconButton({
  path,
  width,
  label,
  onPress,
  color,
}: IconButtonProps & { path: string; width?: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        padding: 10,
        marginLeft: -10,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Line d={path} {...(width !== undefined && { width })} {...(color && { color })} />
    </Pressable>
  )
}

export const BackButton = (props: IconButtonProps) => (
  <IconButton {...props} path="M15 5l-7 7 7 7" />
)
export const CogButton = (props: IconButtonProps) => <IconButton {...props} path={COG} />

export const FilterButton = (props: IconButtonProps) => (
  <IconButton {...props} path="M4 8 H20 M4 16 H20 M9 5.5 V10.5 M15 13.5 V18.5" />
)

interface OnPictureProps extends IconButtonProps {
  readonly icon: keyof typeof ON_PICTURE
}
const ON_PICTURE = {
  close: "M6 6L18 18M18 6L6 18",
  turn: "M4 11A8 8 0 0 1 18.500 7.500M19 3.500V8H14.500M20 13A8 8 0 0 1 5.500 16.500M5 20.500V16H9.500",
} as const

/** Round and dark, so that it can be seen on any picture. */
export const PictureButton = ({ icon, label, onPress }: OnPictureProps) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed }) => ({
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.label,
      opacity: pressed ? 0.6 : 1,
    })}
  >
    <Line d={ON_PICTURE[icon]} width={1.7} />
  </Pressable>
)

const HEART =
  "M12 20 C5 15 3 11.5 3 8.5 C3 5.5 5.2 4 7.5 4 C9.5 4 11 5 12 6.8 C13 5 14.5 4 16.5 4 C18.8 4 21 5.5 21 8.5 C21 11.5 19 15 12 20 Z"

export const Heart = ({ color }: { color: string }) => (
  <Svg width={28} height={28} viewBox="0 0 24 24">
    <Path d={HEART} fill={color} />
  </Svg>
)
const DIAMOND = "M7 4 H17 L21 9 L12 20 L3 9 Z M3 9 H21 M9 9 L12 20 L15 9"

export const Diamond = ({ color = colors.gold, size = 27 }: { color?: string; size?: number }) => (
  <Line d={DIAMOND} color={color} size={size} width={1.7} />
)

/** Diamonds that lie over each other, so each one hides a part of the one before. */
export const DiamondPile = ({ count }: { count: number }) => (
  <View style={{ flexDirection: "row", width: 92 }}>
    {Array.from({ length: count }, (_, at) => (
      <Svg
        // biome-ignore lint/suspicious/noArrayIndexKey: they only differ in their place
        key={at}
        width={36}
        height={36}
        viewBox="0 0 24 24"
        style={{ marginLeft: at === 0 ? 0 : -13 }}
      >
        <Path
          d={DIAMOND}
          fill={colors.bubble}
          stroke={colors.gold}
          strokeWidth={1.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    ))}
  </View>
)
export const Camera = () => (
  <Line d="M3 7 H15 V17 H3 Z M15 11 L21 8 V16 L15 13" color={colors.gold} width={1.6} />
)
export const SoundOff = ({ size = 24 }: { size?: number }) => (
  <Line
    d="M4 9 H8 L13 5 V19 L8 15 H4 Z M17 9.5 L21 14.5 M21 9.5 L17 14.5"
    size={size}
    width={1.6}
  />
)
export const SoundOn = ({ size = 24 }: { size?: number }) => (
  <Line
    size={size}
    d="M4 9 H8 L13 5 V19 L8 15 H4 Z M16.5 9 C18 10.5 18 13.5 16.5 15 M19 6.5 C22 9.5 22 14.5 19 17.5"
    width={1.6}
  />
)
export const Bulb = ({ color = colors.text }: { color?: string }) => (
  <Line
    d="M9 17.5 C9 15 6 13.5 6 9.5 a6 6 0 0 1 12 0 C18 13.5 15 15 15 17.5 Z M10 21 H14"
    color={color}
    size={22}
    width={1.6}
  />
)
export const Pause = () => <Line d="M9 6 V18 M15 6 V18" color={colors.onWhite} width={2.6} />
export const Play = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24">
    <Path d="M8 5 L19 12 L8 19 Z" fill={colors.onWhite} />
  </Svg>
)
export const Pin = () => (
  <Line
    d="M12 21 C7 15 5.5 12.5 5.5 9.5 a6.5 6.5 0 0 1 13 0 C18.5 12.5 17 15 12 21 Z M12 7 a2.5 2.5 0 1 0 0.01 0 Z"
    color={colors.gold}
    size={34}
    width={1.3}
  />
)
export const Eye = () => (
  <Line
    d="M2 12 C6 5 18 5 22 12 C18 19 6 19 2 12 Z M12 9 a3 3 0 1 0 0.01 0 Z"
    size={22}
    width={1.6}
  />
)

const TABS = {
  people: "M7 3 H19 V17 H7 Z M7 7 H4 V21 H16 V17",
  chats: "M4 5 H20 V16 H11 L7 20 V16 H4 Z",
  you: "M12 4 a4 4 0 1 0 0.01 0 Z M4 21 C5 15 19 15 20 21",
} as const

export const TabIcon = ({
  tab,
  focused,
  hasNews = false,
}: {
  tab: keyof typeof TABS
  focused: boolean
  hasNews?: boolean
}) => (
  <View>
    <Line d={TABS[tab]} color={focused ? colors.text : colors.faint} size={26} width={1.6} />
    {hasNews && (
      <View
        style={{
          position: "absolute",
          top: -1,
          right: -3,
          width: 12,
          height: 12,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: colors.ground,
          backgroundColor: colors.rose,
        }}
      />
    )}
  </View>
)

export const Plus = () => <Line d="M12 5V19M5 12H19" color={colors.quiet} width={1.6} />

/** Leads to another screen. */
export const Forward = () => <Line d="M9 5l7 7-7 7" color={colors.faint} size={20} />
const SHIELD = "M12 3L20 6V12C20 17 16 20 12 21C8 20 4 17 4 12V6Z"

export const Shield = () => <Line d={SHIELD} color={colors.gold} size={20} />
export const ShieldButton = (props: IconButtonProps) => <IconButton {...props} path={SHIELD} />
export const DotsButton = (props: IconButtonProps) => (
  <IconButton {...props} path="M5 12h0.010M12 12h0.010M19 12h0.010" width={3} />
)
export const PhotoCamera = () => (
  <Line
    d="M3 7.500H7.500L9 5H15L16.500 7.500H21V19H3ZM12 9.300a3.700 3.700 0 1 0 0.010 0Z"
    width={1.7}
  />
)
export const Microphone = ({ color }: { color: string }) => (
  <Line
    d="M12 3.500a3 3 0 0 1 3 3V11.500a3 3 0 0 1-6 0V6.500a3 3 0 0 1 3-3ZM6 11.500a6 6 0 0 0 12 0M12 17.500V21"
    color={color}
    width={1.7}
  />
)
export const VideoCamera = ({ color }: { color: string }) => (
  <Line
    d="M5 6.500H13.500A2 2 0 0 1 15.500 8.500V15.500A2 2 0 0 1 13.500 17.500H5A2 2 0 0 1 3 15.500V8.500A2 2 0 0 1 5 6.500ZM15.500 10.500L21 7.500V16.500L15.500 13.500"
    color={color}
    width={1.7}
  />
)
export const Close = () => <Line d={ON_PICTURE.close} size={22} width={1.7} />
/** A lock, and an arrow that points to it. */
export const Lock = () => (
  <>
    <Line d="M6 11H18V20H6ZM8.500 11V8a3.500 3.500 0 0 1 7 0V11" size={22} width={1.7} />
    <Line d="M6 15L12 9L18 15" size={20} width={1.7} />
  </>
)
export const SendArrow = ({ color }: { color: string }) => (
  <Line d="M12 20V5M5.500 11L12 4.500L18.500 11" color={color} size={22} width={2} />
)

export const Tick = ({ size = 18 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d="M5 12.5l4.5 4.5L19 7.5"
      fill="none"
      stroke={colors.text}
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
)
