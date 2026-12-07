import { describe, expect, test } from "bun:test"

import {
  bytesToHex,
  hexToBytes,
  isHash256,
  parseFiberHex,
  toFiberHex,
} from "../src/hex.ts"

describe("fiber hex", () => {
  test("encodes integers the way Fiber serde does", () => {
    expect(toFiberHex(0n)).toBe("0x0")
    expect(toFiberHex(100_000_000n)).toBe("0x5f5e100")
    expect(toFiberHex(14_400_000n)).toBe("0xdbba00")
    expect(toFiberHex(4500n)).toBe("0x1194")
  })

  test("rejects a negative integer", () => {
    expect(() => toFiberHex(-1n)).toThrow("non-negative")
  })

  test("round-trips a hash and an amount", () => {
    const bytes = new Uint8Array(32).fill(0xab)
    const hex = bytesToHex(bytes)
    expect(hex).toBe(`0x${"ab".repeat(32)}`)
    expect(isHash256(hex)).toBe(true)
    expect(hexToBytes(hex)).toEqual(bytes)
    expect(parseFiberHex("0x5f5e100")).toBe(100_000_000n)
  })

  test("rejects a short hash", () => {
    expect(isHash256("0xabcd")).toBe(false)
    expect(isHash256("abcd".repeat(16))).toBe(false)
  })
})
