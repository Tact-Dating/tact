import type { X509Certificate } from "node:crypto"

export const isFrom = (child: X509Certificate, parent: X509Certificate) =>
  child.checkIssued(parent) && child.verify(parent.publicKey)

export const isValidAt =
  (at: number) =>
  ({ validFrom, validTo }: X509Certificate) =>
    Date.parse(validFrom) <= at && at <= Date.parse(validTo)

/** One piece of a certificate's file: what kind it is, and what is in it. */
interface Piece {
  readonly tag: number
  readonly content: Buffer
}

export const piecesOf = (bytes: Buffer): ReadonlyArray<Piece> => {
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

/**
 * What a certificate says under one of Apple's marks, or undefined without it. Looks only where
 * these marks belong. The other fields can hold what a developer chose.
 */
export const readMark = (certificate: X509Certificate, mark: string): Buffer | undefined => {
  const [whole] = piecesOf(Buffer.from(certificate.raw))
  const [facts] = piecesOf(whole?.content ?? Buffer.alloc(0))
  const extensions = piecesOf(facts?.content ?? Buffer.alloc(0)).find(({ tag }) => tag === 0xa3)
  const [list] = piecesOf(extensions?.content ?? Buffer.alloc(0))
  for (const { content } of piecesOf(list?.content ?? Buffer.alloc(0))) {
    const parts = piecesOf(content)
    if (parts[0]?.content.toString("hex") === mark) return parts.at(-1)?.content
  }
  return undefined
}
