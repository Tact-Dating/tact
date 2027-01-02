import type { AppProof } from "@tact/api"

/** The part of "@expo/app-integrity" that asks Apple. */
export interface Attest {
  readonly isSupported: boolean
  readonly generateKeyAsync: () => Promise<string>
  readonly attestKeyAsync: (key: string, challenge: string) => Promise<string>
}

/** Apple usually needs a second. Nobody waits much longer for it. */
const LONGEST = 10_000

/**
 * Lets Apple sign the code of a face check, which shows the server that our own app ran it. It
 * never fails: without a proof, the server hears why and decides.
 */
export const proveApp = async (code: string, attest: Attest | null): Promise<AppProof> => {
  if (attest === null) return none("not an iPhone")
  if (!attest.isSupported) return none("not supported")
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<AppProof>((resolve) => {
    timer = setTimeout(() => resolve(none("too slow")), LONGEST)
  })
  const signed = async (): Promise<AppProof> => {
    // A new key each time, so there is none to keep or to lose. People do this once or twice.
    const key = await attest.generateKeyAsync()
    return { _tag: "AppAttest", key, attestation: await attest.attestKeyAsync(key, code) }
  }
  try {
    return await Promise.race([signed(), late])
  } catch (cause) {
    return none(codeOf(cause))
  } finally {
    clearTimeout(timer)
  }
}

const none = (why: string): AppProof => ({ _tag: "None", why: why.slice(0, 100) })

const codeOf = (cause: unknown) =>
  cause instanceof Error && "code" in cause ? String(cause.code) : "unknown"
