import { createHash, X509Certificate } from "node:crypto"
import { decode, decodeFirst } from "cborg"
import { isFrom, isValidAt, piecesOf, readMark } from "../appleCertificates.ts"

/** Apple signs apps with this one, "Apple App Attestation Root CA". */
const ATTEST_ROOT = new X509Certificate(
  Buffer.from(
    "MIICITCCAaegAwIBAgIQC/O+DvHN0uD7jG5yH2IXmDAKBggqhkjOPQQDAzBSMSYwJAYDVQQDDB1BcHBsZSBBcHAg" +
      "QXR0ZXN0YXRpb24gUm9vdCBDQTETMBEGA1UECgwKQXBwbGUgSW5jLjETMBEGA1UECAwKQ2FsaWZvcm5pYTAeFw0y" +
      "MDAzMTgxODMyNTNaFw00NTAzMTUwMDAwMDBaMFIxJjAkBgNVBAMMHUFwcGxlIEFwcCBBdHRlc3RhdGlvbiBSb290" +
      "IENBMRMwEQYDVQQKDApBcHBsZSBJbmMuMRMwEQYDVQQIDApDYWxpZm9ybmlhMHYwEAYHKoZIzj0CAQYFK4EEACID" +
      "YgAERTHhmLW07ATaFQIEVwTtT4dyctdhNbJhFs/Ii2FdCgAHGbpphY3+d8qjuDngIN3WVhQUBHAoMeQ/cLiP1sOU" +
      "tgjqK9auYen1mMEvRq9Sk3Jm5X8U62H+xTD3FE9TgS41o0IwQDAPBgNVHRMBAf8EBTADAQH/MB0GA1UdDgQWBBSs" +
      "kRBTM72+aEH/pwyp5frq5eWKoTAOBgNVHQ8BAf8EBAMCAQYwCgYIKoZIzj0EAwMDaAAwZQIwQgFGnByvsiVbpTKw" +
      "Sga0kP0e8EeDS4+sQmTvb7vn53O5+FRXgeLhpJ06ysC5PrOyAjEAp5U4xDgEgllF7En3VcE3iexZZtKeYnpqtijV" +
      "oyFraWVIyd/dganmrduC1bmTBGwD",
    "base64",
  ),
)

/** Where Apple's certificate holds the sum of what it signed: 1.2.840.113635.100.8.2. */
const SIGNED_SUM = "2a864886f763640802"

const STORE = Buffer.from("appattest\0\0\0\0\0\0\0")
const DEVELOPMENT = Buffer.from("appattestdevelop")

/** How the app got on the phone, in newer versions of iOS: TestFlight, Xcode, the App Store. */
const TESTFLIGHT = 2
const XCODE = 3
const APP_STORE = 4

export interface OurApps {
  /** The SHA-256 of "<team id>.<bundle id>" of each, in hex. */
  readonly ids: ReadonlyArray<string>
  /** Also apps that a developer put on the phone. Only for test servers. */
  readonly development: boolean
}

export interface Attested {
  readonly key: string
  readonly attestation: string
}

/**
 * Fails unless Apple says that one of our apps, unchanged and on a real iPhone, made this key for
 * exactly what the app gave it to sign, which is the sum of our code. The steps are the ones in Apple's "Validating apps that connect to your
 * server". The key is new each time and never used again, so nothing about it is kept.
 */
export const checkAppAttest = (
  { key, attestation }: Attested,
  given: Uint8Array,
  apps: OurApps,
  now: number,
  root = ATTEST_ROOT,
): void => {
  const holds = (what: string, is: boolean) => {
    if (!is) throw new Error(what)
  }
  const { fmt, attStmt, authData } = decode(Buffer.from(attestation, "base64")) as {
    fmt?: unknown
    attStmt?: { x5c?: unknown }
    authData?: unknown
  }
  const x5c = attStmt?.x5c
  if (fmt !== "apple-appattest" || !Array.isArray(x5c) || !(authData instanceof Uint8Array)) {
    throw new Error("not an attestation")
  }
  holds("two certificates", x5c.length === 2)
  const [leaf, middle] = x5c.map((each) => new X509Certificate(each as Uint8Array)) as [
    X509Certificate,
    X509Certificate,
  ]
  holds(
    "from Apple",
    isFrom(middle, root) &&
      isFrom(leaf, middle) &&
      middle.ca &&
      !leaf.ca &&
      [leaf, middle].every(isValidAt(now)),
  )

  // Apple's signature covers the code, and everything that is read below.
  const facts = Buffer.from(authData)
  const sum = sha256(facts, given)
  const [field] = piecesOf(readMark(leaf, SIGNED_SUM) ?? Buffer.alloc(0))
  const [holder] = piecesOf(field?.content ?? Buffer.alloc(0))
  const [signed] = piecesOf(holder?.content ?? Buffer.alloc(0))
  holds("for this code", signed?.content.equals(sum) === true)

  const keyId = Buffer.from(key, "base64")
  const point = leaf.publicKey.export({ type: "spki", format: "der" }).subarray(-65)
  holds("for this key", sha256(point).equals(keyId))

  // Which app, flags, how often the key was used, which kind of app, and the id of the key.
  holds("our app", apps.ids.includes(facts.toString("hex", 0, 32)))
  holds("a new key", facts.readUInt32BE(33) === 0)
  const kind = facts.subarray(37, 53)
  const isDevelopment = kind.equals(DEVELOPMENT)
  holds("a kind that counts", kind.equals(STORE) || (isDevelopment && apps.development))
  holds("the id of the key", facts.readUInt16BE(53) === 32 && facts.subarray(55, 87).equals(keyId))

  // Older versions of iOS leave this out.
  const [, more] = decodeFirst(facts.subarray(87), { useMaps: true })
  if (more.length === 0) return
  const { apple_validation_category_01: from } = decode(more) as Record<string, unknown>
  if (from === undefined) return
  holds("how it got there", from instanceof Uint8Array && from.length === 4)
  const category = Buffer.from(from as Uint8Array).readUInt32LE(0)
  const allowed = apps.development ? [TESTFLIGHT, APP_STORE, XCODE] : [TESTFLIGHT, APP_STORE]
  holds("from a place that counts", allowed.includes(category))
}

export const sha256 = (...parts: ReadonlyArray<Uint8Array | string>) => {
  const hash = createHash("sha256")
  for (const part of parts) hash.update(part)
  return hash.digest()
}
