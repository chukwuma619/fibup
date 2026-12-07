import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from "node:crypto"

const ALGORITHM = "aes-256-gcm"
const NONCE_BYTES = 12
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
  return hexToBytes(hex)
}

export function encryptPreimage(
  preimage: Uint8Array,
  key: Uint8Array
): EncryptedPreimage {
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, nonce)
  const ciphertext = Buffer.concat([cipher.update(preimage), cipher.final()])
  return {
    ciphertext: new Uint8Array(ciphertext),
    nonce: new Uint8Array(nonce),
    tag: new Uint8Array(cipher.getAuthTag()),
  }
}

export function decryptPreimage(
  encrypted: EncryptedPreimage,
  key: Uint8Array
): Uint8Array {
  if (encrypted.nonce.length !== NONCE_BYTES) {
    throw new Error("preimage nonce must be 12 bytes")
  }
  const decipher = createDecipheriv(ALGORITHM, key, encrypted.nonce)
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

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    const pair = hex.slice(index * 2, index * 2 + 2)
    bytes[index] = Number.parseInt(pair, 16)
  }
  return bytes
}
