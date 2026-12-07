import { describe, expect, test } from "bun:test"

import { defaultFeeNgn, shannonsForNgn } from "./math.js"

describe("shannonsForNgn", () => {
  test("₦1000 at ₦2.34 per CKB rounds up with a 2% spread", () => {
    expect(shannonsForNgn(1000, 0, 2.34, 0.02)).toBe(43589743590n)
    expect(shannonsForNgn(1000, 0, 2.34)).toBe(43589743590n)
  })

  test("₦1000 at ₦2.34 per CKB with no spread is about 427 CKB", () => {
    expect(shannonsForNgn(1000, 0, 2.34, 0)).toBe(42735042736n)
  })

  test("adds a whole-naira fee before the spread", () => {
    expect(shannonsForNgn(1000, 10, 2.34, 0.02)).toBe(44025641026n)
  })

  test("rejects amounts, rates, and spreads outside the quote rules", () => {
    expect(() => shannonsForNgn(0, 0, 2.34)).toThrow(/amountNgn/)
    expect(() => shannonsForNgn(10.5, 0, 2.34)).toThrow(/amountNgn/)
    expect(() => shannonsForNgn(1000, -1, 2.34)).toThrow(/feeNgn/)
    expect(() => shannonsForNgn(1000, 0, 0)).toThrow(/ngnPerCkb/)
    expect(() => shannonsForNgn(1000, 0, Number.NaN)).toThrow(/ngnPerCkb/)
    expect(() => shannonsForNgn(1000, 0, 2.34, -0.01)).toThrow(/spread/)
    expect(() => shannonsForNgn(1000, 0, 2.34, 0.21)).toThrow(/spread/)
  })
})

describe("defaultFeeNgn", () => {
  test("floors 1% to a whole naira", () => {
    expect(defaultFeeNgn(1000)).toBe(10)
    expect(defaultFeeNgn(99)).toBe(0)
  })
})
