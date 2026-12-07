import type { FiberHex } from "./types.js"

const INTEGER_HEX = /^0x[\da-f]+$/i
const HASH256_HEX = /^0x[\da-f]{64}$/i

export function toFiberHex(value: number | bigint): FiberHex {
  const parsed = typeof value === "bigint" ? value : toBigInt(value)
  if (parsed < 0n) {
    throw new Error("Fiber hex cannot be negative")
  }
  return `0x${parsed.toString(16)}`
}

export function parseFiberHex(value: FiberHex): bigint {
  if (!INTEGER_HEX.test(value)) {
    throw new Error(`Invalid Fiber hex: ${value}`)
  }
  return BigInt(value)
}

export function isHash256(value: string): value is FiberHex {
  return HASH256_HEX.test(value)
}

export function bytesToHex(bytes: Uint8Array): FiberHex {
  let hex = ""
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0")
  }
  return `0x${hex}`
}

export function hexToBytes(value: FiberHex): Uint8Array {
  if (!INTEGER_HEX.test(value)) {
    throw new Error(`Invalid Fiber hex: ${value}`)
  }
  const body = value.slice(2)
  if (body.length % 2 !== 0) {
    throw new Error(`Fiber hex byte string must have an even length: ${value}`)
  }
  const bytes = new Uint8Array(body.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    const pair = body.slice(index * 2, index * 2 + 2)
    bytes[index] = Number.parseInt(pair, 16)
  }
  return bytes
}

function toBigInt(value: number): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new Error(
      "Fiber hex number must be a safe integer; use bigint for larger values"
    )
  }
  return BigInt(value)
}
