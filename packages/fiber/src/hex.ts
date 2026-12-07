const HASH256 = /^0x[0-9a-fA-F]{64}$/
const HEX_BODY = /^[0-9a-fA-F]*$/

export function isHash256(value: string): boolean {
  return HASH256.test(value)
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = ""
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0")
  }
  return `0x${hex}`
}

export function hexToBytes(value: string): Uint8Array {
  const body = hexBody(value, "hex")
  if (body.length % 2 !== 0) {
    throw new Error("hex must contain an even number of digits")
  }
  const bytes = new Uint8Array(body.length / 2)
  for (let index = 0; index < bytes.length; index += 1) {
    const pair = body.slice(index * 2, index * 2 + 2)
    bytes[index] = Number.parseInt(pair, 16)
  }
  return bytes
}

/** Fiber `u64` / `u128` fields: `0x` plus lowercase hex, with no leading zeros. */
export function toFiberHex(value: bigint): string {
  if (value < 0n) {
    throw new Error("Fiber hex integers must be non-negative")
  }
  if (value === 0n) return "0x0"
  return `0x${value.toString(16)}`
}

export function parseFiberHex(value: string): bigint {
  const body = hexBody(value, "Fiber hex integer")
  if (body.length === 0) {
    throw new Error("Fiber hex integer is missing digits")
  }
  return BigInt(`0x${body}`)
}

function hexBody(value: string, name: string): string {
  if (!value.startsWith("0x") && !value.startsWith("0X")) {
    throw new Error(`${name} must be 0x-prefixed`)
  }
  const body = value.slice(2)
  if (!HEX_BODY.test(body)) {
    throw new Error(`${name} contains a non-hex digit`)
  }
  return body
}
