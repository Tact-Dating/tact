import { View } from "react-native"
import { Breathing } from "../ui/Loading.tsx"
import { colors } from "../ui/theme.ts"
import { WhileLoading } from "../ui/WhileLoading.tsx"

/** Like a real talk: who, how wide and how high. */
const SHAPES = [
  { mine: false, width: "58%", height: 46 },
  { mine: true, width: "44%", height: 46 },
  { mine: true, width: "66%", height: 70 },
  { mine: false, width: "72%", height: 70 },
  { mine: false, width: "36%", height: 46 },
  { mine: true, width: "52%", height: 46 },
] as const

/** Stands where the messages will be until the chat is open. */
export function OpeningChat({ onAgain }: { onAgain: () => void }) {
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "flex-end",
        overflow: "hidden",
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <WhileLoading loaded={{ failed: false, again: onAgain }}>
        <View style={{ gap: 10 }}>
          {SHAPES.map(({ mine, width, height }, at) => (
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
                backgroundColor: mine ? colors.burgundy : colors.bubble,
              }}
            />
          ))}
        </View>
      </WhileLoading>
    </View>
  )
}
