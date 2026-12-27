import { X509Certificate } from "node:crypto"

/** The certificate that Apple signs everything about purchases with, "Apple Root CA - G3". */
export const APPLE_ROOT =
  "63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79"

/**
 * Apple's marks in the other two. Without them, a certificate that Apple gave to any developer
 * would do. They are 1.2.840.113635.100.6.11.1 and 1.2.840.113635.100.6.2.1, as in the file.
 */
const SIGNS_PURCHASES = "2a864886f76364060b01"
const SIGNS_FOR_APPLE = "2a864886f76364060201"

/**
 * Reads what Apple signed, or fails if it wasn't Apple. That is enough to believe it, so nobody
 * has to be asked, and we need no key.
 */
export const readSignedByApple = async (signed: string, root = APPLE_ROOT): Promise<unknown> => {
  const [head = "", body = "", signature = "", ...more] = signed.split(".")
  const { alg, x5c } = readJson(head) as { alg?: unknown; x5c?: unknown }
  if (more.length > 0 || alg !== "ES256" || !Array.isArray(x5c) || x5c.length !== 3) {
    throw new Error("This is not how Apple signs")
  }
  const payload = readJson(body) as { signedDate?: unknown }
  const chain = x5c.map((each) => new X509Certificate(Buffer.from(String(each), "base64")))
  const [leaf, middle, top] = chain as [X509Certificate, X509Certificate, X509Certificate]
  // Old purchases may be signed with a certificate that has ended since.
  const at = typeof payload.signedDate === "number" ? payload.signedDate : Date.now()
  const holds =
    top.fingerprint256 === root &&
    isFrom(middle, top) &&
    isFrom(leaf, middle) &&
    middle.ca &&
    !leaf.ca &&
    hasMark(leaf, SIGNS_PURCHASES) &&
    hasMark(middle, SIGNS_FOR_APPLE) &&
    chain.every(
      ({ validFrom, validTo }) => Date.parse(validFrom) <= at && at <= Date.parse(validTo),
    )
  if (!holds) throw new Error("The certificates are not Apple's")

  const curve = { name: "ECDSA", namedCurve: "P-256" }
  const key = await crypto.subtle.importKey(
    "jwk",
    leaf.publicKey.export({ format: "jwk" }) as JsonWebKey,
    curve,
    false,
    ["verify"],
  )
  const isTheirs = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    Buffer.from(signature, "base64url"),
    Buffer.from(`${head}.${body}`),
  )
  if (!isTheirs) throw new Error("The signature is wrong")
  return payload
}

const readJson = (part: string): unknown => JSON.parse(Buffer.from(part, "base64url").toString())

const isFrom = (child: X509Certificate, parent: X509Certificate) =>
  child.checkIssued(parent) && child.verify(parent.publicKey)

/** One piece of a certificate's file: what kind it is, and what is in it. */
interface Piece {
  readonly tag: number
  readonly content: Buffer
}

const piecesOf = (bytes: Buffer): ReadonlyArray<Piece> => {
  const pieces: Array<Piece> = []
  let at = 0
  while (at < bytes.length) {
    const tag = bytes.readUInt8(at)
    const first = bytes.readUInt8(at + 1)
    const extra = first < 0x80 ? 0 : first - 0x80
    const length = extra === 0 ? first : bytes.readUIntBE(at + 2, extra)
    const start = at + 2 + extra
    at = start + length
    if (at > bytes.length) throw new Error("The certificate is cut off")
    pieces.push({ tag, content: bytes.subarray(start, at) })
  }
  return pieces
}

/** Looks only where these marks belong. The other fields can hold what a developer chose. */
const hasMark = (certificate: X509Certificate, mark: string) => {
  const [whole] = piecesOf(Buffer.from(certificate.raw))
  const [facts] = piecesOf(whole?.content ?? Buffer.alloc(0))
  const extensions = piecesOf(facts?.content ?? Buffer.alloc(0)).find(({ tag }) => tag === 0xa3)
  const [list] = piecesOf(extensions?.content ?? Buffer.alloc(0))
  return piecesOf(list?.content ?? Buffer.alloc(0)).some(
    ({ content }) => piecesOf(content)[0]?.content.toString("hex") === mark,
  )
}
