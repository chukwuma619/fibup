import { describe, expect, test } from "bun:test"

import { ckbHash, paymentHash, sha256 } from "./hash.js"

const FIXTURE = new Uint8Array(32).fill(0x11)

// blake2b-256 personalization "ckb-default-hash", and SHA-256, of 32 * 0x11.
const CKB_FIXTURE =
  "0x0e980cbe0b76eed0d53aa6e1f4febe500500147098fb251e18ee565f7cc12d81"
const SHA_FIXTURE =
  "0x02d449a31fbb267c8f352e9968a79e3e5fc95c1bbeaa502fd6454ebde5a4bedc"

describe("payment hashes", () => {
  test("ckbHash and sha256 are stable 32-byte hashes and differ", () => {
    expect(ckbHash(FIXTURE)).toBe(CKB_FIXTURE)
    expect(sha256(FIXTURE)).toBe(SHA_FIXTURE)
    expect(ckbHash(FIXTURE)).not.toBe(sha256(FIXTURE))
    expect(ckbHash(FIXTURE)).toHaveLength(66)
    expect(sha256(FIXTURE)).toHaveLength(66)
  })

  test("paymentHash selects the requested algorithm", () => {
    expect(paymentHash(FIXTURE, "ckb_hash")).toBe(ckbHash(FIXTURE))
    expect(paymentHash(FIXTURE, "sha256")).toBe(sha256(FIXTURE))
  })
})
