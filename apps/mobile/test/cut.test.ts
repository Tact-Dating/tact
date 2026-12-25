import { expect, it } from "vitest"
import { clock, firstCut, moveCut } from "../src/video/cut.ts"

it("keeps between 1 and 30 seconds, and pushes the other end if it has to", () => {
  expect(firstCut(12.4)).toEqual([0, 12.4])
  expect(firstCut(60)).toEqual([0, 30])
  expect(moveCut([0, 30], 0, 10, 60)).toEqual([10, 30])
  expect(moveCut([0, 30], 1, 45, 60)).toEqual([15, 45])
  expect(moveCut([20, 50], 0, 5, 60)).toEqual([5, 35])
  expect(moveCut([10, 20], 0, 19, 60)).toEqual([19, 20])
  expect(moveCut([10, 20], 1, 11, 60)).toEqual([10, 11])
})

it("stays inside of the film", () => {
  expect(moveCut([0, 5], 0, -4, 5)).toEqual([0, 5])
  expect(moveCut([0, 5], 0, 9, 5)).toEqual([4, 5])
  expect(moveCut([0, 5], 1, 9, 5)).toEqual([0, 5])
  expect(moveCut([0, 5], 1, 0, 5)).toEqual([0, 1])
  expect(moveCut([0, 0.8], 0, 0.5, 0.8)).toEqual([0, 0.8])
  expect(moveCut([0, 0.8], 1, 0.2, 0.8)).toEqual([0, 0.8])
})

it("shows a time like a clock", () => {
  expect([0, 7.9, 60, 75].map(clock)).toEqual(["0:00", "0:07", "1:00", "1:15"])
})
