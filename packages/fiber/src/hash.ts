import { blake2b } from "@noble/hashes/blake2b"
import { sha256 as sha256Bytes } from "@noble/hashes/sha2"

import { bytesToHex } from "./hex.js"
import type { FiberHashAlgorithm, FiberHex } from "./types.js"

/** CKB blake2b-256 personalization. Exactly 16 bytes. */
const CKB_HASH_PERSONALIZATION = "ckb-default-hash"

export function randomPreimage(): Uint8Array {
  const preimage = new Uint8Array(32)
  crypto.getRandomValues(preimage)
  return preimage
}

export function ckbHash(data: Uint8Array): FiberHex {
  return bytesToHex(
    blake2b(data, {
      dkLen: 32,
      personalization: CKB_HASH_PERSONALIZATION,
    })
  )
}

export function sha256(data: Uint8Array): FiberHex {
  return bytesToHex(sha256Bytes(data))
}

export function paymentHash(
  preimage: Uint8Array,
  algorithm: FiberHashAlgorithm
): FiberHex {
  switch (algorithm) {
    case "ckb_hash":
      return ckbHash(preimage)
    case "sha256":
      return sha256(preimage)
    default: {
      const exhaustive: never = algorithm
      throw new Error(`Unknown hash algorithm: ${String(exhaustive)}`)
    }
  }
}
