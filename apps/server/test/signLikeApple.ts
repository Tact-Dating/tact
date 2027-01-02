import { execFileSync } from "node:child_process"
import { createPrivateKey, sign, X509Certificate } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const SIGNER = "basicConstraints=critical,CA:FALSE\n1.2.840.113635.100.6.11.1=ASN1:NULL\n"
const MIDDLE = "basicConstraints=critical,CA:TRUE\n1.2.840.113635.100.6.2.1=ASN1:NULL\n"

/** Certificates like Apple's, but our own, and a way to sign with them. */
export const madeUpApple = (over: { signer?: string; middle?: string } = {}) => {
  const folder = mkdtempSync(join(tmpdir(), "apple-"))
  const at = (name: string) => join(folder, name)
  const openssl = (...args: ReadonlyArray<string>) =>
    execFileSync("openssl", args, { stdio: "pipe" })
  const newKey = (name: string) =>
    openssl("ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", at(`${name}.key`))
  const certify = (name: string, by: string, extensions: string) => {
    newKey(name)
    writeFileSync(at(`${name}.txt`), extensions)
    openssl("req", "-new", "-key", at(`${name}.key`), "-subj", `/CN=${name}`, "-out", at("asks"))
    openssl(
      ...["x509", "-req", "-in", at("asks"), "-days", "30", "-set_serial", "7"],
      ...["-CA", at(`${by}.pem`), "-CAkey", at(`${by}.key`)],
      ...["-extfile", at(`${name}.txt`), "-out", at(`${name}.pem`)],
    )
  }
  try {
    newKey("root")
    openssl(
      ...["req", "-x509", "-new", "-key", at("root.key"), "-days", "30"],
      ...["-subj", "/CN=root", "-out", at("root.pem")],
    )
    certify("middle", "root", over.middle ?? MIDDLE)
    certify("signer", "middle", over.signer ?? SIGNER)
    const chain = ["signer", "middle", "root"].map(
      (name) => new X509Certificate(readFileSync(at(`${name}.pem`))),
    )
    const key = createPrivateKey(readFileSync(at("signer.key")))
    const x5c = chain.map(({ raw }) => raw.toString("base64"))
    return {
      root: chain[2]?.fingerprint256 ?? "",
      sign: (payload: object) => signWith(key, x5c, payload),
    }
  } finally {
    rmSync(folder, { recursive: true })
  }
}

export const signWith = (
  key: ReturnType<typeof createPrivateKey>,
  x5c: ReadonlyArray<string>,
  payload: object,
) => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  const text = `${part({ alg: "ES256", x5c })}.${part(payload)}`
  const signature = sign("sha256", Buffer.from(text), { key, dsaEncoding: "ieee-p1363" })
  return `${text}.${signature.toString("base64url")}`
}
