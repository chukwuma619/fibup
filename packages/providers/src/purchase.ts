import { ProviderError } from "./errors.ts"
import {
  isFiatCurrency,
  isNetwork,
  isNetworkForProduct,
  isProduct,
  type Network,
  type Product,
  type TopupRequest,
} from "./types.ts"

export type TopupTarget = {
  product: Product
  network: Network
  recipient: string
  variationCode?: string
}

export function normalizeTarget(input: TopupTarget): TopupTarget {
  if (typeof input !== "object" || input === null) {
    throw new ProviderError("topup target must be an object", "invalid")
  }
  if (typeof input.product !== "string" || !isProduct(input.product)) {
    throw new ProviderError(
      "product must be airtime, data, esim, gift-card, electricity, or tv",
      "invalid"
    )
  }
  if (typeof input.network !== "string" || !isNetwork(input.network)) {
    throw new ProviderError("network is not supported", "invalid")
  }
  if (!isNetworkForProduct(input.product, input.network)) {
    throw new ProviderError(
      `${input.network} is not valid for ${input.product}`,
      "invalid"
    )
  }
  if (typeof input.recipient !== "string") {
    throw new ProviderError("recipient must be a string", "invalid")
  }
  const recipient = normalizeRecipient(input.product, input.recipient)
  if (
    input.variationCode !== undefined &&
    typeof input.variationCode !== "string"
  ) {
    throw new ProviderError("variationCode must be a string", "invalid")
  }
  const variation = input.variationCode?.trim() ?? ""
  switch (input.product) {
    case "airtime":
      if (variation !== "") {
        throw new ProviderError(
          "variationCode is only valid for data, esim, gift-card, electricity, or tv",
          "invalid"
        )
      }
      return {
        product: input.product,
        network: input.network,
        recipient,
      }
    case "data":
    case "esim":
    case "gift-card":
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(variation)) {
        throw new ProviderError(
          `${input.product} purchases require a variationCode`,
          "invalid"
        )
      }
      return {
        product: input.product,
        network: input.network,
        recipient,
        variationCode: variation,
      }
    case "electricity":
      if (variation !== "prepaid" && variation !== "postpaid") {
        throw new ProviderError(
          "electricity purchases require variationCode prepaid or postpaid",
          "invalid"
        )
      }
      return {
        product: input.product,
        network: input.network,
        recipient,
        variationCode: variation,
      }
    case "tv":
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(variation)) {
        throw new ProviderError(
          "tv purchases require a variationCode",
          "invalid"
        )
      }
      return {
        product: input.product,
        network: input.network,
        recipient,
        variationCode: variation,
      }
    default: {
      const exhaustive: never = input.product
      throw new ProviderError(
        `unsupported product: ${String(exhaustive)}`,
        "invalid"
      )
    }
  }
}

export function normalizeTopup(request: TopupRequest): TopupRequest {
  const target = normalizeTarget(request)
  const minor = Math.round(request.amount * 100)
  if (
    typeof request.amount !== "number" ||
    !Number.isFinite(request.amount) ||
    request.amount <= 0 ||
    Math.abs(request.amount * 100 - minor) > 1e-6 ||
    !Number.isSafeInteger(minor) ||
    minor <= 0
  ) {
    throw new ProviderError(
      "amount must be a positive number with at most 2 decimal places in the face currency",
      "invalid"
    )
  }
  if (!isFiatCurrency(request.currency)) {
    throw new ProviderError(
      "currency must be NGN, GHS, KES, GBP, EUR, or USD",
      "invalid"
    )
  }
  return {
    ...target,
    amount: request.amount,
    currency: request.currency,
    requestId: request.requestId,
  }
}

function normalizeRecipient(product: Product, recipient: string): string {
  const trimmed = recipient.trim()
  if (product === "esim" || product === "gift-card") {
    if (
      trimmed.length > 254 ||
      /[\0\s]/.test(trimmed) ||
      !/^[^\s@]+@[^\s@.]+\.[^\s@]+$/.test(trimmed) ||
      trimmed.includes("..")
    ) {
      throw new ProviderError("recipient must be an email address", "invalid")
    }
    return trimmed.toLowerCase()
  }
  if (!/^\d{10,16}$/.test(trimmed)) {
    throw new ProviderError("recipient must be 10 to 16 digits", "invalid")
  }
  return trimmed
}

export function sameTopup(left: TopupRequest, right: TopupRequest): boolean {
  return (
    left.product === right.product &&
    left.network === right.network &&
    left.recipient === right.recipient &&
    left.amount === right.amount &&
    left.currency === right.currency &&
    left.variationCode === right.variationCode &&
    left.requestId === right.requestId
  )
}
