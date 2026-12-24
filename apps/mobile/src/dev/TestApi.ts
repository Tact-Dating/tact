import { TestRpcs } from "@tact/api/dev"
import { AtomRpc } from "effect/reactivity"
import { rpcProtocol } from "../api.ts"

/** The calls that only the development server answers. */
export class TestApi extends AtomRpc.Service<TestApi>()("@tact/mobile/TestApi", {
  group: TestRpcs,
  protocol: rpcProtocol,
}) {}
