import { FiberRpcError } from "./errors.ts"
import { isHash256, parseFiberHex } from "./hex.ts"
import { requireRecord } from "./parse.ts"
import { isFiberPaymentStatus, type FiberPaymentStatus } from "./types.ts"

export type DryRunPayment = {
  paymentHash: string
  status: FiberPaymentStatus
  feeShannons: bigint
  hopCount: number | null
}

export type KeysendResult = {
  paymentHash: string
  status: FiberPaymentStatus
  feeShannons: bigint
}

export function readKeysendResult(value: unknown): KeysendResult {
  const dryRun = readDryRunPayment(value)
  return {
    paymentHash: dryRun.paymentHash,
    status: dryRun.status,
    feeShannons: dryRun.feeShannons,
  }
}

export function readDryRunPayment(value: unknown): DryRunPayment {
  const record = requireRecord(value, "send_payment")
  const paymentHash =
    typeof record.payment_hash === "string"
      ? record.payment_hash.trim().toLowerCase()
      : ""
  if (!isHash256(paymentHash)) {
    throw new FiberRpcError(
      "dry run is missing a payment hash",
      -1,
      "send_payment"
    )
  }
  const status = typeof record.status === "string" ? record.status : ""
  if (!isFiberPaymentStatus(status)) {
    throw new FiberRpcError(
      `unexpected payment status: ${status}`,
      -1,
      "send_payment"
    )
  }
  if (typeof record.fee !== "string") {
    throw new FiberRpcError("dry run is missing a fee", -1, "send_payment")
  }
  return {
    paymentHash,
    status,
    feeShannons: parseFiberHex(record.fee),
    hopCount: readHopCount(record.routers),
  }
}

function readHopCount(value: unknown): number | null {
  if (value === undefined) return null
  if (!Array.isArray(value)) {
    throw new FiberRpcError(
      "payment routers must be an array",
      -1,
      "send_payment"
    )
  }
  const first: unknown = value[0]
  if (first === undefined) return 0
  if (typeof first !== "object" || first === null || !("nodes" in first)) {
    throw new FiberRpcError(
      "payment route is missing nodes",
      -1,
      "send_payment"
    )
  }
  const nodes = first.nodes
  if (!Array.isArray(nodes)) {
    throw new FiberRpcError(
      "payment route is missing nodes",
      -1,
      "send_payment"
    )
  }
  return nodes.length
}
