import { describe, expect, test } from "bun:test"

import { randomPreimage } from "@workspace/fiber"

import {
  decryptPreimage,
  encryptPreimage,
  parseAppSecret,
  preimagesMatch,
} from "../src/worker/index.ts"

const SECRET = parseAppSecret(
  "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"
)

describe("preimage encryption", () => {
  test("round-trips a 32-byte preimage and rejects the wrong key", () => {
    const preimage = randomPreimage()
    const encrypted = encryptPreimage(preimage, SECRET)

    expect(decryptPreimage(encrypted, SECRET)).toEqual(preimage)
    expect(preimagesMatch(preimage, decryptPreimage(encrypted, SECRET))).toBe(
      true
    )
    expect(preimagesMatch(preimage, randomPreimage())).toBe(false)
    expect(preimagesMatch(preimage, preimage.slice(0, 16))).toBe(false)

    const other = parseAppSecret(`0x${"ab".repeat(32)}`)
    expect(() => decryptPreimage(encrypted, other)).toThrow(
      "failed authentication"
    )
  })

  test("rejects a tampered ciphertext and a key that is not 32 bytes", () => {
    const encrypted = encryptPreimage(randomPreimage(), SECRET)
    encrypted.ciphertext[0] = encrypted.ciphertext[0]! ^ 0xff
    expect(() => decryptPreimage(encrypted, SECRET)).toThrow(
      "failed authentication"
    )
    expect(() =>
      encryptPreimage(randomPreimage(), SECRET.slice(0, 31))
    ).toThrow("32 bytes")
  })

  test("parses a 32-byte hex secret with or without a 0x prefix", () => {
    expect(parseAppSecret(`0x${"aa".repeat(32)}`)).toHaveLength(32)
    expect(() => parseAppSecret("abcd")).toThrow("32 bytes of hex")
    expect(() => parseAppSecret("zz".repeat(32))).toThrow("32 bytes of hex")
  })
})
