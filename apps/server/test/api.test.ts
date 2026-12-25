import { ageOn, isRealDate, lineProblem, nameProblem, readPhoneNumber, signOf } from "@tact/api"
import { expect, it } from "vitest"

it("reads Polish numbers however they are typed", () => {
  for (const typed of ["512345678", "+48 512 345 678", "0048 512-345-678", "+48512345678"]) {
    expect(readPhoneNumber(typed)).toBe("+48512345678")
  }
  for (const typed of ["", "+", "+4", "+48 ", "512 345", "+48 5123456789"]) {
    expect(readPhoneNumber(typed)).toBe("unfinished")
  }
  for (const typed of ["+49 151", "+1 202 555 0100", "0044 7700 900123"]) {
    expect(readPhoneNumber(typed)).toBe("foreign")
  }
})

it("counts whole years, also around a birthday and on 29 February", () => {
  expect(ageOn("2026-12-24", "2008-12-24")).toBe(18)
  expect(ageOn("2026-12-23", "2008-12-24")).toBe(17)
  expect(ageOn("2026-02-28", "2008-02-29")).toBe(17)
  expect(ageOn("2026-03-01", "2008-02-29")).toBe(18)
  expect(isRealDate("2008-02-29")).toBe(true)
  expect(isRealDate("2007-02-29")).toBe(false)
  expect(isRealDate("2007-13-01")).toBe(false)
})

it("keeps contacts and pretend staff out of names, but not ordinary ones", () => {
  for (const name of ["Ania", "Żaneta", "Jean-Luc", "O'Brien", "Paper Lantern", "Mia 27"]) {
    expect(nameProblem(name), name).toBeNull()
  }
  for (const name of ["insta: ania", "@ania", "512 345 678", "ania.pl", "ig: ania"]) {
    expect(nameProblem(name), name).toBe("contact")
  }
  expect(nameProblem("Tact Support")).toBe("staff")
  expect(nameProblem("A")).toBe("length")
  expect(nameProblem("A".repeat(21))).toBe("length")
  expect(nameProblem(" Ania")).toBe("length")
})

it("keeps contacts out of the line on a profile, but not ordinary sentences", () => {
  const fine = [
    "",
    "Looking for someone to get lost with.",
    "Back at 7:30, awake until 2.",
    "Tea or coffee?\nBoth.",
    "Mam 180 cm i 2 koty",
  ]
  for (const line of fine) expect(lineProblem(line), line).toBeNull()
  for (const line of ["write me: ig: ania", "@ania.k", "call 512 345 678", "see ania.pl"]) {
    expect(lineProblem(line), line).toBe("contact")
  }
  expect(lineProblem("a".repeat(121))).toBe("length")
  expect(lineProblem("a\nb\nc\nd\ne\nf")).toBe("length")
})

it("keeps insults out of names and lines, however they are spelled", () => {
  const names = [
    "Kurwa",
    "KURW4",
    "k.u.r.w.a",
    "Kuuurwa",
    "Skurwysyn",
    "Сука",
    "Пі́зда",
    "Hurensohn",
  ]
  names.push(
    "Arschlöcher",
    "Maricón",
    "b1tch",
    "F u c k",
    "N1gger",
    "Adolf Hitler",
    "Gandon гандон",
  )
  for (const name of names) expect(nameProblem(name), name).toBe("insult")
  for (const line of [
    "no sluts",
    "Spierdalajcie stąd",
    "ты шлюха",
    "¡Hijo de puta!",
    "Fick dich",
  ]) {
    expect(lineProblem(line), line).toBe("insult")
  }
})

it("leaves names and sentences alone that only look like insults", () => {
  const names = ["Dick", "Kike", "Nazim", "Shitij", "Cuntz", "Sukanya", "Żydrunas", "Жидков"]
  names.push("Slutsky", "Pedro", "Concha", "Fanny", "Mia 27", "Kutasi", "Нигер", "Debi")
  for (const name of names) expect(nameProblem(name), name).toBeNull()
  const lines = [
    "Coffee, fuck yes",
    "Mam sukę Lunę i dwa koty",
    "Kręcę pedałami do 100 km",
    "Débil por el chocolate",
    "жидкий азот и хохлома",
    "Hurra, endlich Wochenende",
    "gay, queer & proud",
    "a b c 1 2 3",
  ]
  for (const line of lines) expect(lineProblem(line), line).toBeNull()
})

it("knows the sign of a birthday, also around New Year", () => {
  expect(signOf("1995-03-20")).toBe("pisces")
  expect(signOf("1995-03-21")).toBe("aries")
  expect(signOf("1995-12-31")).toBe("capricorn")
  expect(signOf("1996-01-01")).toBe("capricorn")
  expect(signOf("1996-01-20")).toBe("aquarius")
})
