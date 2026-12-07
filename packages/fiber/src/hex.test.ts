import { describe, expect, test } from "bun:test"

import { isHash256, parseFiberHex, toFiberHex } from "./hex.js"

describe("toFiberHex", () => {
  test("encodes integers without leading zeros", () => {
    expect(toFiberHex(100)).toBe("0x64")
    expect(toFiberHex(4500)).toBe("0x1194")
    expect(toFiberHex(14_400_000)).toBe("0xdbba00")
    expect(toFiberHex(0)).toBe("0x0")
    expect(toFiberHex(0n)).toBe("0x0")
    expect(toFiberHex(100_000_000n)).toBe("0x5f5e100")
  })

  test("rejects negatives", () => {
    expect(() => toFiberHex(-1)).toThrow()
    expect(() => toFiberHex(-1n)).toThrow()
  })

  test("round-trips through parseFiberHex", () => {
    expect(parseFiberHex(toFiberHex(4500))).toBe(4500n)
    expect(parseFiberHex("0x0")).toBe(0n)
  })
})

describe("isHash256", () => {
  test("accepts a 32-byte hex value and rejects short integers", () => {
    expect(isHash256(`0x${"11".repeat(32)}`)).toBe(true)
    expect(isHash256("0x64")).toBe(false)
    expect(isHash256(`0x${"11".repeat(31)}`)).toBe(false)
  })
})
