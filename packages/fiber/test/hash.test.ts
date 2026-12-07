import { describe, expect, test } from "bun:test"

import { paymentHash, randomPreimage } from "../src/hash.ts"

describe("payment hashes", () => {
  test("ckb_hash matches blake2b-256 with the CKB personalization", () => {
    expect(paymentHash(new TextEncoder().encode("hello"), "ckb_hash")).toBe(
      "0x2da1289373a9f6b7ed21db948f4dc5d942cf4023eaef1d5a2b1a45b9d12d1036"
    )
    expect(paymentHash(new Uint8Array(), "ckb_hash")).toBe(
      "0x44f4c69744d5f8c55d642062949dcae49bc4e7ef43d388c5a12f42b5633d163e"
    )
  })

  test("sha256 matches the standard digest", () => {
    expect(paymentHash(new TextEncoder().encode("hello"), "sha256")).toBe(
      "0x2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
    )
  })

  test("draws a 32-byte preimage", () => {
    const left = randomPreimage()
    const right = randomPreimage()
    expect(left).toHaveLength(32)
    expect(right).toHaveLength(32)
    expect(left).not.toEqual(right)
  })
})
