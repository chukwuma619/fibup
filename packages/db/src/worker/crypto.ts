import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"

import { hexToBytes } from "@workspace/fiber"

const ALGORITHM = "aes-256-gcm"
const NONCE_BYTES = 12
const AUTH_TAG_BYTES = 16
const PREIMAGE_BYTES = 32
const KEY_BYTES = 32
const HEX_KEY = /^(?:0x)?([0-9a-fA-F]{64})$/

export type EncryptedPreimage = {
  ciphertext: Uint8Array
  nonce: Uint8Array
  tag: Uint8Array
}

export function parseAppSecret(secret: string): Uint8Array {
  const match = HEX_KEY.exec(secret.trim())
  const hex = match?.[1]
  if (hex === undefined) {
    throw new Error("APP_SECRET must be 32 bytes of hex")
  }
  return hexToBytes(`0x${hex}`)
}

export function encryptPreimage(
  preimage: Uint8Array,
  key: Uint8Array,
  aad?: Uint8Array
): EncryptedPreimage {
  if (preimage.length !== PREIMAGE_BYTES) {
    throw new Error("preimage must be 32 bytes")
  }
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv(ALGORITHM, aesKey(key), nonce, {
    authTagLength: AUTH_TAG_BYTES,
  })
  if (aad !== undefined) {
    cipher.setAAD(aad)
  }
  const ciphertext = Buffer.concat([cipher.update(preimage), cipher.final()])
  return {
    ciphertext: new Uint8Array(ciphertext),
    nonce: new Uint8Array(nonce),
    tag: new Uint8Array(cipher.getAuthTag()),
  }
}

export function decryptPreimage(
  encrypted: EncryptedPreimage,
  key: Uint8Array,
  aad?: Uint8Array
): Uint8Array {
  if (encrypted.nonce.length !== NONCE_BYTES) {
    throw new Error("preimage nonce must be 12 bytes")
  }
  if (encrypted.tag.length !== AUTH_TAG_BYTES) {
    throw new Error("preimage auth tag must be 16 bytes")
  }
  const decipher = createDecipheriv(ALGORITHM, aesKey(key), encrypted.nonce, {
    authTagLength: AUTH_TAG_BYTES,
  })
  if (aad !== undefined) {
    decipher.setAAD(aad)
  }
  decipher.setAuthTag(encrypted.tag)
  try {
    const plain = Buffer.concat([
      decipher.update(encrypted.ciphertext),
      decipher.final(),
    ])
    return new Uint8Array(plain)
  } catch (error) {
    throw new Error("preimage ciphertext failed authentication", {
      cause: error,
    })
  }
}

export function preimagesMatch(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

function aesKey(key: Uint8Array): Buffer {
  if (key.length !== KEY_BYTES) {
    throw new Error("APP_SECRET must be 32 bytes")
  }
  return Buffer.from(key)
}
