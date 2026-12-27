import { execFileSync } from "node:child_process"
import { createPublicKey, X509Certificate } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { encode } from "cborg"
import { assert, describe, it } from "vitest"
import { checkAppAttest, sha256 } from "../src/accounts/appAttest.ts"
import { APPLES_SAMPLE } from "./attestation.ts"

const idOf = (app: string) => sha256(app).toString("hex")

const store = (id: string) => ({ ids: [id], development: false })

describe("Apple's own sample", () => {
  const ids = idOf("1234567890.com.example.myapp")
  const at = Date.parse("2026-04-21T00:00:00Z")
  const { code } = APPLES_SAMPLE
  const check = (over: { id?: string; at?: number; code?: string; key?: string } = {}) =>
    checkAppAttest(
      { ...APPLES_SAMPLE, key: over.key ?? APPLES_SAMPLE.key },
      // Their app gave Apple the text itself, and not its sum like ours.
      Buffer.from(over.code ?? code),
      store(over.id ?? ids),
      over.at ?? at,
    )

  it("holds up to its last step, because it is part of the system and no app from the store", () => {
    assert.throws(() => check(), /^from a place that counts$/)
  })
  it("doesn't hold for another code, app, key or time", () => {
    assert.throws(() => check({ code: "another" }), /^for this code$/)
    assert.throws(() => check({ id: idOf("1234567890.com.example.other") }), /^our app$/)
    assert.throws(() => check({ key: sha256("another").toString("base64") }), /^for this key$/)
    assert.throws(() => check({ at: Date.parse("2026-05-01") }), /^from Apple$/)
  })
})

/** An attestation like Apple's, but from certificates of our own. */
const madeUp = (over: { kind?: string; used?: number; from?: number | null } = {}) => {
  const folder = mkdtempSync(join(tmpdir(), "attest-"))
  const at = (name: string) => join(folder, name)
  const openssl = (...args: ReadonlyArray<string>) =>
    execFileSync("openssl", args, { stdio: "pipe" })
  const certify = (name: string, by: string, extensions: string) => {
    writeFileSync(at("extensions"), extensions)
    openssl("req", "-new", "-key", at(`${name}.key`), "-subj", `/CN=${name}`, "-out", at("asks"))
    openssl(
      ...["x509", "-req", "-in", at("asks"), "-days", "3", "-set_serial", "7"],
      ...["-CA", at(`${by}.pem`), "-CAkey", at(`${by}.key`)],
      ...["-extfile", at("extensions"), "-out", at(`${name}.pem`)],
    )
  }
  const read = (name: string) => new X509Certificate(readFileSync(at(`${name}.pem`)))
  try {
    for (const [name, curve] of [
      ["root", "secp384r1"],
      ["middle", "secp384r1"],
      ["leaf", "prime256v1"],
    ] as const) {
      openssl("ecparam", "-name", curve, "-genkey", "-noout", "-out", at(`${name}.key`))
    }
    openssl(
      ...["req", "-x509", "-new", "-key", at("root.key"), "-days", "3"],
      ...["-subj", "/CN=root", "-out", at("root.pem")],
    )
    certify("middle", "root", "basicConstraints=critical,CA:TRUE\n")

    const point = createPublicKey(readFileSync(at("leaf.key")))
      .export({ type: "spki", format: "der" })
      .subarray(-65)
    const keyId = sha256(point)
    const counts = Buffer.alloc(5)
    counts.writeUInt32BE(over.used ?? 0, 1)
    const category = Buffer.alloc(4)
    category.writeUInt32LE(over.from ?? 3)
    const authData = Buffer.concat([
      sha256("TEAM.app"),
      counts,
      Buffer.from((over.kind ?? "appattestdevelop").padEnd(16, "\0")),
      Buffer.from([0, 32]),
      keyId,
      encode(new Map<number, unknown>([[1, 2]])),
      ...(over.from === null ? [] : [encode({ apple_validation_category_01: category })]),
    ])
    const sum = sha256(authData, sha256("code")).toString("hex")
    certify(
      "leaf",
      "middle",
      `basicConstraints=critical,CA:FALSE\n1.2.840.113635.100.8.2=DER:3024a1220420${sum}\n`,
    )
    const attestation = encode({
      fmt: "apple-appattest",
      attStmt: { x5c: [read("leaf").raw, read("middle").raw], receipt: Buffer.alloc(1) },
      authData,
    })
    return {
      proof: {
        key: keyId.toString("base64"),
        attestation: Buffer.from(attestation).toString("base64"),
      },
      root: read("root"),
    }
  } finally {
    rmSync(folder, { recursive: true })
  }
}

describe("an app on a phone", () => {
  const check = (over: Parameters<typeof madeUp>[0], development: boolean) => {
    const { proof, root } = madeUp(over)
    checkAppAttest(
      proof,
      sha256("code"),
      { ids: [idOf("TEAM.app")], development },
      Date.now(),
      root,
    )
  }
  const fromStore = { kind: "appattest", from: 4 }

  it("counts from the store, and from Xcode on a test server", () => {
    check(fromStore, false)
    check(fromStore, true)
    check({}, true)
    // Before iOS says how the app got there.
    check({ ...fromStore, from: null }, false)
  })
  it("doesn't count from Xcode where real people are", () => {
    assert.throws(() => check({}, false), /^a kind that counts$/)
    assert.throws(() => check({ ...fromStore, from: 3 }, false), /^from a place that counts$/)
  })
  it("doesn't count with a used key, or with certificates that aren't Apple's", () => {
    assert.throws(() => check({ used: 1 }, true), /^a new key$/)
    const { proof } = madeUp()
    const apps = { ids: [idOf("TEAM.app")], development: true }
    assert.throws(() => checkAppAttest(proof, sha256("code"), apps, Date.now()), /^from Apple$/)
    const junk = { key: "", attestation: "bm90aGluZw==" }
    assert.throws(() => checkAppAttest(junk, sha256("code"), apps, Date.now()))
  })
})
