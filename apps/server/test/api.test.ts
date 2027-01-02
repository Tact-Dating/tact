import {
  ageOn,
  hidesContact,
  isRealDate,
  Line,
  lineProblem,
  nameProblem,
  PhoneNumber,
  ProfileChange,
  readPhoneNumber,
  signOf,
} from "@tact/api"
import { Schema } from "effect"
import { expect, it } from "vitest"
import { phoneLabel } from "../src/accounts/labels.ts"

it("reads phone numbers however they are typed", () => {
  for (const typed of ["512345678", "+48 512 345 678", "0048 512-345-678", "+48512345678"]) {
    expect(readPhoneNumber(typed)).toBe("+48512345678")
  }
  for (const typed of ["", "+", "+4", "+48 ", "512 345", "+48 5123456789"]) {
    expect(readPhoneNumber(typed)).toBe("unfinished")
  }
  for (const typed of ["+3", "+49 151", "+380 50 123", "+49 30 123456", "+7"]) {
    expect(readPhoneNumber(typed), typed).toBe("unfinished")
  }
  // The last three are from Kazakhstan, Jersey and Switzerland.
  for (const typed of ["+1 202 555 0100", "+90", "+7 701 123 4567", "+44 7797 712345", "+41 78"]) {
    expect(readPhoneNumber(typed), typed).toBe("foreign")
  }
})

it("takes mobile numbers from the EU, the UK, the Balkans, Ukraine, Belarus and Russia", () => {
  for (const [typed, number, label] of [
    ["+49 1512 3456789", "+4915123456789", "+49 ••• ••• 789"],
    ["0044 7400 123456", "+447400123456", "+44 ••• ••• 456"],
    ["+44 07400 123456", "+447400123456", "+44 ••• ••• 456"],
    ["+39 312 345 6789", "+393123456789", "+39 ••• ••• 789"],
    ["+355 67 212 3456", "+355672123456", "+355 ••• ••• 456"],
    ["+387 61 123 456", "+38761123456", "+387 ••• ••• 456"],
    ["+383 44 123 456", "+38344123456", "+383 ••• ••• 456"],
    ["+381 60 1234567", "+381601234567", "+381 ••• ••• 567"],
    ["+382 67 622 901", "+38267622901", "+382 ••• ••• 901"],
    ["+389 72 345 678", "+38972345678", "+389 ••• ••• 678"],
    ["+375 29 123-45-67", "+375291234567", "+375 ••• ••• 567"],
    ["+7 916 123-45-67", "+79161234567", "+7 ••• ••• 567"],
    ["+380 50 123 4567", "+380501234567", "+380 ••• ••• 567"],
  ] as const) {
    const phone = readPhoneNumber(typed)
    expect(phone).toBe(number)
    expect(phoneLabel(PhoneNumber.make(phone))).toBe(label)
  }
  // The same phone, written in a second way, could open a second account.
  expect(Schema.is(PhoneNumber)("+4407400123456")).toBe(false)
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

it("finds contacts on a profile however they are written, and little else", () => {
  const contacts = [
    "+48 512 345 678",
    "512-345-678",
    "5I2 34S 678",
    "five one two three four five six seven eight",
    "pięć jeden dwa trzy cztery pięć sześć siedem osiem",
    "347 123 4567",
    "https://t.me/anna",
    "www.anna.blog",
    "anna.com",
    "bit.ly/anna",
    "anna kropka pl",
    "write to anna@mail.example",
    "anna.k at gmail",
    "@anna",
    "insta: anna_k",
    "insta annakow",
    "anna_k",
    "Dog person\nig: annakow\nWarsaw",
    "мій телеграм annakow",
    "інста: annakow",
    "Пиши у вотсап",
    "snap = annak",
    "Dog person, insta annakow",
    "Hiking. ig annakow. Coffee",
  ]
  for (const text of contacts) expect(hidesContact(text), text).toBe(true)
  const fine = [
    "1,80 m",
    "1.80m, 75 kg, 1995",
    "Born in 1995, in Warsaw since 2019",
    "2019-2024 in Berlin",
    "Rok 2019, 2020 i 2021 w Berlinie",
    "10 000 km by bike",
    "Concert on 25.12.2026 at 19:40",
    "Something I dream of. Always",
    "Oh snap. That was good",
    "Tea.Really",
    "Work 9-17, sleep 23-7",
    "3 cats, 2 dogs, 1 me",
    "24/7 coffee",
    "Rock'n'roll & jazz",
    "Do 100 punktów za humor",
    "El punto es reír",
    "I/O nerd, C++ and TypeScript",
    "Looking for a good signal",
    "Dog person, no insta, no drama",
    "Not an insta girl, sorry",
    "Шукаю людину на 100%",
    "90s kid, 80s music, 00s films",
    "St. Petersburg, os. Kolorowe 12",
    "Zodiac: Leo. Height: 182",
    "5 minutes away... or 10",
    "SOS! LOL. 1000000 ideas",
  ]
  for (const text of fine) expect(hidesContact(text), text).toBe(false)
  for (const name of ["Anna_k", "Anna@", "insta anna"])
    expect(nameProblem(name), name).toBe("contact")
  for (const name of ["Anna K", "Anna91", "Ola 1995", "J.R.", "Mary-Jane"]) {
    expect(nameProblem(name), name).toBeNull()
  }
})

it("still reads lines from before a rule grew, but takes no new ones", () => {
  const line = "insta annakow"
  expect(Schema.is(Line)(line)).toBe(true)
  expect(Schema.is(ProfileChange)({ line })).toBe(false)
  expect(Schema.is(ProfileChange)({ line: "Dog person" })).toBe(true)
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
