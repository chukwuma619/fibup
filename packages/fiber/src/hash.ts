import { blake2b } from "@noble/hashes/blake2.js"
import { sha256 } from "@noble/hashes/sha2.js"

import { bytesToHex, isHash256 } from "./hex.ts"

const CKB_PERSONALIZATION = new TextEncoder().encode("ckb-default-hash")

export const FIBER_HASH_ALGORITHMS = ["ckb_hash", "sha256"] as const

export type FiberHashAlgorithm = (typeof FIBER_HASH_ALGORITHMS)[number]

export function isFiberHashAlgorithm(
  value: string
): value is FiberHashAlgorithm {
  switch (value) {
    case "ckb_hash":
    case "sha256":
      return true
    default:
      return false
  }
}

/** `ckb_hash` is blake2b-256 with personalization `ckb-default-hash`. */
export function paymentHash(
  preimage: Uint8Array,
  algorithm: FiberHashAlgorithm
): string {
  const digest = digestPreimage(preimage, algorithm)
  const encoded = bytesToHex(digest)
  if (!isHash256(encoded)) {
    throw new Error("hash digest was not 32 bytes")
  }
  return encoded
}

export function randomPreimage(): Uint8Array {
  const preimage = new Uint8Array(32)
  crypto.getRandomValues(preimage)
  return preimage
}

function digestPreimage(
  preimage: Uint8Array,
  algorithm: FiberHashAlgorithm
): Uint8Array {
  switch (algorithm) {
    case "ckb_hash":
      return blake2b(preimage, {
        dkLen: 32,
        personalization: CKB_PERSONALIZATION,
      })
    case "sha256":
      return sha256(preimage)
    default: {
      const exhaustive: never = algorithm
      throw new Error(`unsupported hash algorithm: ${String(exhaustive)}`)
    }
  }
}
