import { ProviderError } from "./errors.ts"
import { isNetwork, isProduct, type TopupRequest } from "./types.ts"

export function normalizeTopup(request: TopupRequest): TopupRequest {
  if (!isProduct(request.product)) {
    throw new ProviderError("product must be airtime or data", "invalid")
  }
  if (!isNetwork(request.network)) {
    throw new ProviderError("network is not supported", "invalid")
  }
  if (!Number.isSafeInteger(request.amountNgn) || request.amountNgn <= 0) {
    throw new ProviderError(
      "amountNgn must be a positive whole number of naira",
      "invalid"
    )
  }
  const recipient = request.recipient.trim()
  if (!/^\d{10,16}$/.test(recipient)) {
    throw new ProviderError("recipient must be 10 to 16 digits", "invalid")
  }
  const variation = request.variationCode?.trim() ?? ""
  switch (request.product) {
    case "airtime":
      if (variation !== "") {
        throw new ProviderError(
          "variationCode is only valid for data",
          "invalid"
        )
      }
      return {
        product: request.product,
        network: request.network,
        recipient,
        amountNgn: request.amountNgn,
        requestId: request.requestId,
      }
    case "data":
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(variation)) {
        throw new ProviderError(
          "data purchases require a variationCode",
          "invalid"
        )
      }
      return {
        product: request.product,
        network: request.network,
        recipient,
        amountNgn: request.amountNgn,
        variationCode: variation,
        requestId: request.requestId,
      }
    default: {
      const exhaustive: never = request.product
      throw new ProviderError(
        `unsupported product: ${String(exhaustive)}`,
        "invalid"
      )
    }
  }
}

export function serviceId(request: TopupRequest): string {
  switch (request.product) {
    case "airtime":
      return request.network
    case "data":
      return `${request.network}-data`
    default: {
      const exhaustive: never = request.product
      throw new ProviderError(
        `unsupported product: ${String(exhaustive)}`,
        "invalid"
      )
    }
  }
}

export function sameTopup(left: TopupRequest, right: TopupRequest): boolean {
  return (
    left.product === right.product &&
    left.network === right.network &&
    left.recipient === right.recipient &&
    left.amountNgn === right.amountNgn &&
    left.variationCode === right.variationCode &&
    left.requestId === right.requestId
  )
}
