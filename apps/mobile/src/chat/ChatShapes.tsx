import { View } from "react-native"
import { Breathing } from "../ui/Loading.tsx"
import { colors } from "../ui/theme.ts"

/** Like a real talk: who, how wide and how high. */
const SHAPES = [
  { mine: false, width: "58%", height: 46 },
  { mine: true, width: "44%", height: 46 },
  { mine: true, width: "66%", height: 70 },
  { mine: false, width: "72%", height: 70 },
  { mine: false, width: "36%", height: 46 },
  { mine: true, width: "52%", height: 46 },
] as const

/** Stand above the messages while older ones come. */
export const OlderShapes = () => (
  <View style={{ paddingBottom: 10 }}>
    <ChatShapes count={3} />
  </View>
)

/** Stand where the messages will be until the chat is open. */
export const ChatShapes = ({ count = SHAPES.length }: { count?: number }) => (
  <View style={{ gap: 10 }}>
    {SHAPES.slice(0, count).map(({ mine, width, height }, at) => (
      <Breathing
        // biome-ignore lint/suspicious/noArrayIndexKey: they never change
        key={at}
        after={at * 140}
        style={{
          alignSelf: mine ? "flex-end" : "flex-start",
          width,
          height,
          borderRadius: 20,
          [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 6,
          backgroundColor: mine ? "#B9CEC8" : colors.mint,
        }}
      />
    ))}
  </View>
)
