import { useAtomSet } from "@effect/atom-react"
import { type PhotoId, PhotoState } from "@tact/api"
import { View } from "react-native"
import { PROFILE_KEY } from "../api.ts"
import { TestButton } from "../ui/Button.tsx"
import { TestApi } from "./TestApi.ts"

/** Stands in for the check of photos, which lets every photo through in development. */
export function DecidePhoto({ id }: { id: PhotoId }) {
  const decide = useAtomSet(TestApi.mutation("DecideMyPhoto"))
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
      {PhotoState.literals.map((state) => (
        <TestButton
          key={state}
          label={`Test: ${state}`}
          onPress={() => decide({ payload: { id, state }, reactivityKeys: [PROFILE_KEY] })}
        />
      ))}
    </View>
  )
}
