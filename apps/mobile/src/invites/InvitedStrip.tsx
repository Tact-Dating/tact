import { useRouter } from "expo-router"
import { Pressable, View } from "react-native"
import { invitedAtom } from "../api.ts"
import { useTexts } from "../texts/useTexts.ts"
import { Paper } from "../ui/Paper.tsx"
import { PersonPhoto } from "../ui/Person.tsx"
import { Text } from "../ui/Text.tsx"
import { useLoaded } from "../useLoaded.ts"

/** Over the chats, but only while someone who joined with their link waits for an answer. */
export function InvitedStrip() {
  const texts = useTexts()
  const router = useRouter()
  const { value: people = [] } = useLoaded(invitedAtom)
  if (people.length === 0) return null
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push("/invited")}
      style={({ pressed }) => ({ marginBottom: 26, opacity: pressed ? 0.7 : 1 })}
    >
      <Paper
        surface="butter"
        seed={6}
        tilt={-0.6}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 16,
          paddingVertical: 12,
          paddingHorizontal: 16,
        }}
      >
        <View style={{ flexDirection: "row" }}>
          {people.slice(0, 2).map(({ id, photos }, at) => (
            <View key={id} style={at > 0 && { marginLeft: -14 }}>
              <PersonPhoto width={46} height={52} border={3} at={at} photo={photos[0]} />
            </View>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Text look="heading" style={{ fontSize: 23, lineHeight: 26 }}>
            {texts.invite.joined}
          </Text>
          <Text style={{ marginTop: 3, fontSize: 15, lineHeight: 20 }}>
            {texts.invite.sayHello(people.length)}
          </Text>
        </View>
      </Paper>
    </Pressable>
  )
}
