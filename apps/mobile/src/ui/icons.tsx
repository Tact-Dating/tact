import type { LoginKind } from "@tact/api"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path } from "react-native-svg"
import { BACK_LEFT, BACK_SIZE, BACK_TOP } from "./space.ts"
import { useSurface } from "./surface.tsx"
import { colors } from "./theme.ts"

/** Browsers put a drawing without a place of its own under the paper that it stands on. */
const abovePaper = { position: "relative", flexShrink: 0 } as const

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

export function LoginIcon({ kind, color }: { kind: LoginKind; color?: string }) {
  const { text } = useSurface()
  if (kind === "google") {
    return (
      <Svg width={22} height={22} viewBox="0 0 48 48" style={abovePaper}>
        {GOOGLE.map(([color, path]) => (
          <Path key={color} d={path} fill={color} />
        ))}
      </Svg>
    )
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" style={abovePaper}>
      {kind === "apple" ? (
        <Path d={APPLE} fill={color ?? text} />
      ) : (
        <Path
          d={PHONE}
          fill="none"
          stroke={color ?? text}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
      )}
    </Svg>
  )
}

const COG =
  "M19.1 10.0 L21.9 10.3 L21.9 13.7 L19.1 14.0 L18.4 15.6 L20.2 17.8 L17.8 20.2 L15.6 18.4 L14.0 19.1 L13.7 21.9 L10.3 21.9 L10.0 19.1 L8.4 18.4 L6.2 20.2 L3.8 17.8 L5.6 15.6 L4.9 14.0 L2.1 13.7 L2.1 10.3 L4.9 10.0 L5.6 8.4 L3.8 6.2 L6.2 3.8 L8.4 5.6 L10.0 4.9 L10.3 2.1 L13.7 2.1 L14.0 4.9 L15.6 5.6 L17.8 3.8 L20.2 6.2 L18.4 8.4 Z M12 8.8 a3.200 3.200 0 1 0 0 6.400 a3.200 3.200 0 1 0 0 -6.400 Z"

const Line = ({
  d,
  color,
  size = 24,
  width = 1.8,
}: {
  d: string
  color?: string
  size?: number
  width?: number
}) => {
  const { text } = useSurface()
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" style={abovePaper}>
      <Path
        d={d}
        fill="none"
        stroke={color ?? text}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  )
}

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
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Line d={path} {...(width !== undefined && { width })} {...(color && { color })} />
    </Pressable>
  )
}

export const BackButton = (props: IconButtonProps) => (
  <IconButton {...props} path={ON_PICTURE.back} />
)

/** What people need on a picture is a little larger. */
const LIGHT_SIZE = 48

interface OnPictureProps extends IconButtonProps {
  readonly icon: keyof typeof ON_PICTURE
}
const ON_PICTURE = {
  back: "M15 5l-7 7 7 7",
  close: "M6 6L18 18M18 6L6 18",
  turn: "M4 11A8 8 0 0 1 18.500 7.500M19 3.500V8H14.500M20 13A8 8 0 0 1 5.500 16.500M5 20.500V16H9.500",
  cog: COG,
  dots: "M5 12h0.010M12 12h0.010M19 12h0.010",
  filter: "M4 8 H20 M4 16 H20 M9 5.5 V10.5 M15 13.5 V18.5",
  soundOff: "M4 9 H8 L13 5 V19 L8 15 H4 Z M17 9.5 L21 14.5 M21 9.5 L17 14.5",
  soundOn:
    "M4 9 H8 L13 5 V19 L8 15 H4 Z M16.5 9 C18 10.5 18 13.5 16.5 15 M19 6.5 C22 9.5 22 14.5 19 17.5",
} as const

/**
 * Round, so that it can be seen on any picture. `light` is for what people need there,
 * `strong` for the same on a map, which is as light as paper itself. The others stay in the
 * background.
 */
export const PictureButton = ({
  icon,
  label,
  light = false,
  strong = false,
  onPress,
}: OnPictureProps & { light?: boolean; strong?: boolean }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed }) => ({
      width: light || strong ? LIGHT_SIZE : BACK_SIZE,
      height: light || strong ? LIGHT_SIZE : BACK_SIZE,
      borderRadius: 24,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: strong ? colors.pine : light ? colors.paper : colors.label,
      ...(strong && { boxShadow: "0 3px 8px rgba(10,30,27,0.3)" }),
      opacity: pressed ? 0.6 : 1,
    })}
  >
    <Line
      d={ON_PICTURE[icon]}
      color={light ? colors.ink : colors.white}
      size={icon === "cog" ? 22 : 24}
      width={icon === "dots" ? 3 : 1.8}
    />
  </Pressable>
)

/** For a `light` or `strong` button over a picture. On the left, its middle is where the arrow back has its own. */
export function CornerPlace({ right = false, children }: { right?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets()
  const wider = (LIGHT_SIZE - BACK_SIZE) / 2
  return (
    <View
      style={{
        position: "absolute",
        top: insets.top + BACK_TOP - wider,
        [right ? "right" : "left"]: BACK_LEFT - wider,
      }}
    >
      {children}
    </View>
  )
}

/** Closes what fills the screen, like a photo. */
export const CloseCorner = (props: IconButtonProps) => (
  <CornerPlace>
    <PictureButton {...props} light icon="close" />
  </CornerPlace>
)

const HEART =
  "M12 20 C5 15 3 11.5 3 8.5 C3 5.5 5.2 4 7.5 4 C9.5 4 11 5 12 6.8 C13 5 14.5 4 16.5 4 C18.8 4 21 5.5 21 8.5 C21 11.5 19 15 12 20 Z"

const PAPER_HEART =
  "M20 34C8 25 4 19 4 13C4 7 8 4 12.5 4C16 4 18.5 6 20 9C21.5 6 24 4 27.5 4C32 4 36 7 36 13C36 19 32 25 20 34Z"

/** Cut out of coral paper, like the stickers. */
export const PaperHeart = ({ size }: { size: number }) => (
  <Svg width={size} height={size} viewBox="-1 -1 42 40" style={abovePaper}>
    <Path d={PAPER_HEART} fill={colors.paper} stroke={colors.paper} strokeWidth={8} />
    <Path d={PAPER_HEART} fill={colors.coral} stroke={colors.outline} strokeWidth={2.5} />
  </Svg>
)

export const Heart = ({ color }: { color: string }) => (
  <Svg width={28} height={28} viewBox="0 0 24 24" style={abovePaper}>
    <Path d={HEART} fill={color} />
  </Svg>
)
const DIAMOND = "M7 4 H17 L21 9 L12 20 L3 9 Z M3 9 H21 M9 9 L12 20 L15 9"

export const Diamond = ({ color, size = 27 }: { color?: string; size?: number }) => (
  <Line d={DIAMOND} {...(color && { color })} size={size} width={1.7} />
)

/** A diamond on a round piece of blue paper. */
export const BlueDiamond = ({ size }: { size: number }) => (
  <View
    style={{
      width: size,
      height: size,
      borderRadius: size / 2,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.sky,
    }}
  >
    <Diamond color={colors.ink} size={size * 0.56} />
  </View>
)

export const DiamondRow = ({ count }: { count: number }) => (
  <View style={{ flexDirection: "row", gap: 3, width: 92 }}>
    {Array.from({ length: count }, (_, at) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: they only differ in their place
      <BlueDiamond key={at} size={28} />
    ))}
  </View>
)
export const Camera = () => <Line d="M3 7 H15 V17 H3 Z M15 11 L21 8 V16 L15 13" size={28} />
export const PhotoCameraIcon = () => (
  <Line
    d="M3 7.5 H7.5 L9 5 H15 L16.500 7.500 H21 V19 H3 Z M12 9.500 a3.500 3.500 0 1 0 0.010 0 Z"
    size={52}
    width={1.5}
  />
)
export const Pencil = () => (
  <Line
    d="M4 20 L5 15.5 L15.5 5 L19 8.500 L8.500 19 Z M13 7.500 L16.500 11"
    size={28}
    width={1.7}
  />
)
/** Sends something with another app. */
export const ShareIcon = () => (
  <Line d="M12 15 V3 M7.5 7.5 L12 3 L16.5 7.5 M5 12 V21 H19 V12" size={28} width={1.7} />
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
export const Bulb = ({ color = colors.white }: { color?: string }) => (
  <Line
    d="M9 17.5 C9 15 6 13.5 6 9.5 a6 6 0 0 1 12 0 C18 13.5 15 15 15 17.5 Z M10 21 H14"
    color={color}
    size={22}
    width={1.6}
  />
)
export const ArrowDown = () => <Line d="M6 9 L12 15 L18 9" size={18} width={2} />
export const Pause = () => <Line d="M9 6 V18 M15 6 V18" color={colors.ink} width={2.6} />
export const Play = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" style={abovePaper}>
    <Path d="M8 5 L19 12 L8 19 Z" fill={colors.ink} />
  </Svg>
)
export const Pin = ({ size = 30 }: { size?: number }) => (
  <Line
    d="M12 21 C7 15 5.5 12.5 5.5 9.5 a6.5 6.5 0 0 1 13 0 C18.5 12.5 17 15 12 21 Z M12 7 a2.5 2.5 0 1 0 0.01 0 Z"
    size={size}
    width={1.6}
  />
)
/** Stands over the middle of a map, and points to it with its tip. */
export const HeartPin = () => (
  // As high again below it, so that the tip is in the middle and not the whole.
  <View style={{ paddingBottom: 88, filter: "drop-shadow(0 3px 3px rgba(10,30,27,0.35))" }}>
    <Svg width={66} height={88} viewBox="-33 -44 66 88" style={abovePaper}>
      <Path
        d="M0 44C-26 14 -30 4 -30 -8C-30 -26 -16 -38 0 -38C16 -38 30 -26 30 -8C30 4 26 14 0 44Z"
        fill={colors.brick}
        stroke={colors.paper}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <Path
        d="M0 10C-20 -4 -15 -20 -6 -20C-2 -20 0 -16 0 -15C0 -16 2 -20 6 -20C15 -20 20 -4 0 10Z"
        fill={colors.butter}
      />
    </Svg>
  </View>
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
    <Line
      d={TABS[tab]}
      color={focused ? colors.ink : "#71827F"}
      size={26}
      width={focused ? 2.2 : 1.7}
    />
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
          borderColor: colors.paper,
          backgroundColor: colors.news,
        }}
      />
    )}
  </View>
)

export const Plus = () => <Line d="M12 5V19M5 12H19" />

/** Leads to another screen. */
export const Forward = () => {
  const { soft } = useSurface()
  return <Line d="M9 5l7 7-7 7" color={soft} size={20} width={1.7} />
}
const SHIELD = "M12 3L20 6V12C20 17 16 20 12 21C8 20 4 17 4 12V6Z"

export const Shield = ({ color, size = 24 }: { color?: string; size?: number }) => (
  <Line d={SHIELD} {...(color && { color })} size={size} />
)
export const PhoneIcon = ({ color }: { color?: string }) => (
  <Line d={PHONE} {...(color && { color })} />
)
/** Corners around a face, like where the phone looks for one. */
const AROUND = "M3 8V4H8M16 4H21V8M21 16V20H16M8 20H3V16"
type FaceIconProps = { color: string; size?: number }
export const FaceMatches = (props: FaceIconProps) => (
  <Line d={`${AROUND}M8.5 12.5L11 15L15.8 9.5`} width={1.9} {...props} />
)
export const FaceAsked = (props: FaceIconProps) => (
  <Line d={`${AROUND}M9.8 10A2.3 2.3 0 1 1 12 12.6V13.4M12 16.2V16.3`} width={1.9} {...props} />
)
export const ShieldButton = (props: IconButtonProps) => <IconButton {...props} path={SHIELD} />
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
export const LinkIcon = ({ color }: { color: string }) => (
  <Line
    d="M10 14a4 4 0 0 0 6 0l3 -3a4.200 4.200 0 0 0 -6 -6l-1.500 1.500M14 10a4 4 0 0 0 -6 0l-3 3a4.200 4.200 0 0 0 6 6l1.500 -1.500"
    color={color}
  />
)
/** Something waits for the internet. */
export const WaitClock = ({ color, size = 16 }: { color: string; size?: number }) => (
  <Line d="M12 4a8 8 0 1 0 0.010 0Z M12 8V12L14.500 14" color={color} size={size} width={2} />
)
export const NoInternet = ({ color, size = 20 }: { color: string; size?: number }) => (
  <Line
    d="M8.500 16a5 5 0 0 1 7 0 M5 12.500a10 10 0 0 1 5 -2.700M14.500 10a10 10 0 0 1 4.500 2.500 M2 9a14.500 14.500 0 0 1 4.500 -2.900M10.500 5a14.500 14.500 0 0 1 11.500 4 M12 19.500h0.010 M4 3L20 21"
    color={color}
    size={size}
  />
)
export const SendArrow = ({ color }: { color: string }) => (
  <Line d="M12 20V5M5.500 11L12 4.500L18.500 11" color={color} size={22} width={2} />
)

export const Tick = ({ size = 18, color }: { size?: number; color?: string }) => (
  <Line d="M5 12.5l4.5 4.5L19 7.5" {...(color && { color })} size={size} width={2.4} />
)
