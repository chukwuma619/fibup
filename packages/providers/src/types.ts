export type Product = "airtime" | "data"

export type Network = "mtn" | "airtel" | "glo" | "etisalat"

export type PurchaseResult =
  | { kind: "delivered"; ref: string; raw: unknown }
  | { kind: "pending"; ref: string; raw: unknown }
  | { kind: "failed"; ref: string; raw: unknown }

export type PurchaseInput = {
  requestId: string
  product: Product
  network: Network
  recipient: string
  amountNgn: number
  variationCode?: string
}

export interface Provider {
  purchase(input: PurchaseInput): Promise<PurchaseResult>
  requery(requestId: string): Promise<PurchaseResult>
}

export function assertPurchaseInput(input: PurchaseInput): void {
  if (typeof input.requestId !== "string" || input.requestId.trim() === "") {
    throw new Error("requestId is required")
  }

  switch (input.product) {
    case "airtime":
      break
    case "data":
      if (
        typeof input.variationCode !== "string" ||
        input.variationCode.trim() === ""
      ) {
        throw new Error("variationCode is required for data")
      }
      break
    default: {
      const exhaustive: never = input.product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }

  switch (input.network) {
    case "mtn":
    case "airtel":
    case "glo":
    case "etisalat":
      break
    default: {
      const exhaustive: never = input.network
      throw new Error(`unsupported network: ${String(exhaustive)}`)
    }
  }

  if (!Number.isInteger(input.amountNgn) || input.amountNgn <= 0) {
    throw new Error("amountNgn must be a positive integer")
  }

  if (typeof input.recipient !== "string" || input.recipient.trim() === "") {
    throw new Error("recipient is required")
  }
}
