import { Image, View } from "react-native"
import { colors } from "./theme.ts"

/** Stands for the app itself where a person would have their photo. */
export function TactPicture({ size }: { size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.deepBurgundy,
      }}
    >
      <Image
        accessible={false}
        source={require("../../assets/hands.png")}
        style={{ width: size * 0.85, height: size * 0.64 }}
      />
    </View>
  )
}
