import { FiberRpcError } from "./errors.ts"
import { parseFiberHex } from "./hex.ts"

export function requireRecord(
  value: unknown,
  method: string
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new FiberRpcError("Fiber RPC response was not an object", -1, method)
  }
  return value as Record<string, unknown>
}

export function readHexAmount(
  value: unknown,
  method: string,
  message: string
): bigint {
  if (typeof value !== "string") {
    throw new FiberRpcError(message, -1, method)
  }
  try {
    return parseFiberHex(value)
  } catch (error) {
    throw new FiberRpcError(
      error instanceof Error ? error.message : message,
      -1,
      method
    )
  }
}
