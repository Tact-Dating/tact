import { useAtom, useAtomValue } from "@effect/atom-react"
import { TEST_USERS, TestRpcs } from "@tact/api/dev"
import { AsyncResult, AtomRpc } from "effect/reactivity"
import { CHATS_KEY, rpcProtocol } from "../api.ts"
import { sessionAtom } from "../session.ts"
import { MainButton } from "../ui/Button.tsx"

class TestApi extends AtomRpc.Service<TestApi>()("@tact/mobile/TestApi", {
  group: TestRpcs,
  protocol: rpcProtocol,
}) {}

export function StartTestChat() {
  const me = useAtomValue(sessionAtom)?.me
  const [result, start] = useAtom(TestApi.mutation("StartTestChat"))
  const peer = TEST_USERS.find((user) => user.id !== me?.id)
  if (!peer) return null
  return (
    <MainButton
      label={`Test: start a chat with ${peer.name}`}
      disabled={AsyncResult.isWaiting(result)}
      onPress={() => start({ payload: { with: peer.id }, reactivityKeys: [CHATS_KEY] })}
    />
  )
}
