import { readPhoneNumber } from "@tact/api"
import { expect, it } from "vitest"
import { formatPhone, retypePhone } from "../src/signup/phoneFormat.ts"

const type = (start: string, keys: string) => {
  const shown = [start]
  for (const key of keys) shown.push(retypePhone(shown.at(-1) ?? "", shown.at(-1) + key))
  return shown.slice(1)
}

it("groups a number the way its country does", () => {
  for (const [number, grouped] of [
    ["+48512345678", "+48 512 345 678"],
    ["+48123456789", "+48 12 345 67 89"],
    ["512345678", "512 345 678"],
    ["0048512345678", "+48 512 345 678"],
    ["+447700900123", "+44 7700 900123"],
    ["+12025550100", "+1 202 555 0100"],
    ["+380501234567", "+380 50 123 4567"],
  ] as const) {
    expect(formatPhone(number)).toBe(grouped)
    expect(formatPhone(grouped)).toBe(grouped)
  }
})

it("groups the test numbers, and the server still understands them", () => {
  for (let last = 0; last < 10; last++) {
    const shown = type("+48 ", `10000000${last}`).at(-1) ?? ""
    expect(shown).toBe(`+48 100 000 00${last}`)
    expect(readPhoneNumber(shown)).toBe(`+4810000000${last}`)
  }
  expect(formatPhone("100000001")).toBe("100 000 001")
})

it("groups while someone types and deletes at the end", () => {
  expect(type("+48 ", "5123456")).toEqual([
    "+48 5",
    "+48 51",
    "+48 512",
    "+48 512 3",
    "+48 512 34",
    "+48 512 345",
    "+48 512 345 6",
  ])
  expect(type("+48 ", "1000").at(-1)).toBe("+48 100 0")
  // The next key can come before the last grouping is on the screen.
  expect(retypePhone("+48 512 3", "+48 51234")).toBe("+48 512 34")

  let shown = "+48 512 345 678"
  for (let presses = 0; shown !== ""; presses++) {
    expect(presses).toBeLessThan(15)
    shown = retypePhone(shown, shown.slice(0, -1))
  }
})

it("groups a number that was pasted or filled in", () => {
  expect(retypePhone("+48 ", "+48512345678")).toBe("+48 512 345 678")
  expect(retypePhone("+48 ", "512-345-678")).toBe("512 345 678")
  expect(retypePhone("+48 512 345 678", "+48512345678")).toBe("+48 512 345 678")
  // About as long as the number it replaces, so not a fixed digit.
  expect(retypePhone("+44 7700 900123", "+48512345678")).toBe("+48 512 345 678")
  expect(retypePhone("+48 512 345 678", "+48698765432")).toBe("+48 698 765 432")
})

it("leaves the rest in place while a digit in the middle is fixed", () => {
  expect(retypePhone("+48 512 345 678", "+48 512 35 678")).toBe("+48 512 35 678")
  expect(retypePhone("+48 512 35 678", "+48 512 395 678")).toBe("+48 512 395 678")
  expect(retypePhone("+48 512 345 678", "+48 512345 678")).toBe("+48 512345 678")
})
