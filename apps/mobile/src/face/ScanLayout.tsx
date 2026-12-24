import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import Svg, { Circle, Ellipse, Path } from "react-native-svg"
import { Screen } from "../ui/Screen.tsx"
import { Text } from "../ui/Text.tsx"
import { colors, night } from "../ui/theme.ts"
import { MOVES_IN_A_CHECK, type Move } from "./moves.ts"

/** Getting near and looking ahead are one part, and every move is one. */
export const RING = MOVES_IN_A_CHECK + 1

const SIZE = 320
const RADIUS = 136

const ARROWS: Partial<Record<Move, string>> = {
  left: "M-104 -16 L-120 0 L-104 16",
  right: "M104 -16 L120 0 L104 16",
  up: "M-16 -106 L0 -122 L16 -106",
  down: "M-16 106 L0 122 L16 106",
}

const SEAL = `M${Array.from({ length: 24 }, (_, index) => {
  const angle = (index * Math.PI) / 12
  const radius = index % 2 ? 31 : 38
  return `${(98 + radius * Math.cos(angle)).toFixed(1)} ${(98 + radius * Math.sin(angle)).toFixed(1)}`
}).join("L")}Z`

const pointAt = (degrees: number, radius: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180
  return `${(radius * Math.cos(angle)).toFixed(1)} ${(radius * Math.sin(angle)).toFixed(1)}`
}

/** One part of the ring, with a small gap on both sides. */
const arc = (index: number) => {
  const part = 360 / RING
  const from = pointAt(index * part + 4, 150)
  const to = pointAt((index + 1) * part - 4, 150)
  return `M${from} A150 150 0 0 1 ${to}`
}

/** The round window of the face check, with words above and buttons below. */
export function ScanLayout({
  title,
  hint,
  onBack,
  children,
  oval = false,
  arrow,
  done,
  passed = false,
  footer,
}: {
  title: string
  hint: string
  onBack?: (() => void) | undefined
  /** What the window shows. */
  children: ReactNode
  /** Shows how big the face should be. */
  oval?: boolean
  arrow?: Move | undefined
  /** How many parts of the ring are done. */
  done: number
  passed?: boolean
  footer?: ReactNode
}) {
  const arrowPath = arrow && ARROWS[arrow]
  return (
    <Screen on="dark" {...(onBack && { onBack })}>
      <View accessibilityLiveRegion="polite" style={{ minHeight: 104, gap: 8 }}>
        <Text
          look="sheet"
          color={night.text}
          accessibilityRole="header"
          style={{ textAlign: "center" }}
        >
          {title}
        </Text>
        <Text color={night.quiet} style={{ textAlign: "center" }}>
          {hint}
        </Text>
      </View>
      <View
        style={{
          width: SIZE,
          height: SIZE,
          alignSelf: "center",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: RADIUS * 2,
            height: RADIUS * 2,
            borderRadius: RADIUS,
            overflow: "hidden",
            backgroundColor: night.field,
          }}
        >
          {children}
        </View>
        <Svg
          width={SIZE}
          height={SIZE}
          viewBox="-160 -160 320 320"
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
        >
          {oval && (
            <Ellipse
              cx={0}
              cy={-8}
              rx={76}
              ry={94}
              fill="none"
              stroke={night.text}
              strokeWidth={3}
              strokeDasharray="7 9"
              strokeLinecap="round"
            />
          )}
          {arrowPath !== undefined && (
            <>
              {/* The dark line keeps the arrow visible on any background. */}
              {[colors.ink, colors.sun].map((color, index) => (
                <Path
                  key={color}
                  d={arrowPath}
                  fill="none"
                  stroke={color}
                  strokeWidth={index === 0 ? 14 : 8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
            </>
          )}
          {Array.from({ length: RING }, (_, index) => arc(index)).map((path, index) => (
            <Path
              key={path}
              d={path}
              fill="none"
              stroke={index < done ? colors.sun : night.tileLine}
              strokeWidth={10}
              strokeLinecap="round"
            />
          ))}
          {passed && (
            <>
              <Circle cx={98} cy={98} r={42} fill={colors.ink} />
              <Path d={SEAL} fill={colors.sun} />
              <Path
                d="M83 99 L93 110 L114 87"
                fill="none"
                stroke={colors.ink}
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          )}
        </Svg>
      </View>
      <View style={{ minHeight: 116, justifyContent: "flex-end", gap: 10 }}>{footer}</View>
    </Screen>
  )
}
