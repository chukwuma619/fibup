import type { FiatCurrency, Product } from "./types.ts"

const ALPHANUM = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const DIGITS = "0123456789"

export type DemoFulfillment = {
  providerRef: string
  deliverySummary: string
  voucherCode?: string
  meterToken?: string
  meterUnits?: string
  confirmationCode?: string
  esimActivation?: {
    smdpAddress: string
    activationCode: string
    iccid: string
  }
}

export type DemoOrderInput = {
  product: Product
  brand: string
  planLabel: string
  recipient: string
  amount: number
  currency: FiatCurrency
  seed: string
  giftRecipientName?: string
}

/**
 * Deterministic dummy delivery for Fibup's demo provider.
 * Airtime confirms a recharge, eSIMs return an install code, gift cards
 * return a voucher, and bills return a meter token or subscription confirmation.
 */
export function fulfillDemo(input: DemoOrderInput): DemoFulfillment {
  const providerRef = `FBP-${pick(input.seed, ALPHANUM, 8, "ref")}`
  switch (input.product) {
    case "airtime":
      return {
        providerRef,
        deliverySummary: `${formatFace(input.amount, input.currency)} ${input.brand} airtime sent to ${input.recipient}`,
      }
    case "data":
      return {
        providerRef,
        deliverySummary: `${input.planLabel} (${input.brand}) activated on ${input.recipient}`,
      }
    case "esim":
      return esimDelivery(input, providerRef)
    case "gift-card":
      return giftCardDelivery(input, providerRef)
    case "electricity":
      return electricityDelivery(input, providerRef)
    case "tv":
      return tvDelivery(input, providerRef)
    default: {
      const exhaustive: never = input.product
      throw new Error(`unsupported product: ${String(exhaustive)}`)
    }
  }
}

function esimDelivery(
  input: DemoOrderInput,
  providerRef: string
): DemoFulfillment {
  const smdpAddress = "smdp.fibup.io"
  const matchingId = `FBP-${pick(input.seed, ALPHANUM, 5, "esim-a")}-${pick(input.seed, ALPHANUM, 5, "esim-b")}`
  const iccid = `89234001${pick(input.seed, DIGITS, 11, "iccid")}`
  const activationCode = `LPA:1$${smdpAddress}$${matchingId}`
  return {
    providerRef,
    deliverySummary: `${input.brand} (${input.planLabel}) is ready to install`,
    esimActivation: { smdpAddress, activationCode, iccid },
  }
}

function giftCardDelivery(
  input: DemoOrderInput,
  providerRef: string
): DemoFulfillment {
  const voucherCode = [
    pick(input.seed, ALPHANUM, 4, "v1"),
    pick(input.seed, ALPHANUM, 4, "v2"),
    pick(input.seed, ALPHANUM, 4, "v3"),
    pick(input.seed, ALPHANUM, 4, "v4"),
  ].join("-")
  return {
    providerRef,
    deliverySummary: input.giftRecipientName
      ? `${input.brand} (${input.planLabel}) issued for ${input.giftRecipientName}`
      : `${input.brand} (${input.planLabel}) code is ready`,
    voucherCode,
  }
}

function electricityDelivery(
  input: DemoOrderInput,
  providerRef: string
): DemoFulfillment {
  const postpaid = input.planLabel.toLowerCase().includes("postpaid")
  if (postpaid) {
    return {
      providerRef,
      deliverySummary: `${formatFace(input.amount, input.currency)} ${input.brand} postpaid bill paid for meter ${input.recipient}`,
      confirmationCode: `POSTPAID-${pick(input.seed, ALPHANUM, 8, "post")}`,
    }
  }
  const digits = pick(input.seed, DIGITS, 20, "meter")
  const meterToken = digits.match(/.{1,4}/g)?.join("-") ?? digits
  const kwh =
    input.currency === "NGN"
      ? (input.amount / 209.5).toFixed(1)
      : input.currency === "GHS"
        ? (input.amount / 1.8).toFixed(1)
        : input.currency === "KES"
          ? (input.amount / 26.0).toFixed(1)
          : null
  return {
    providerRef,
    deliverySummary: `${formatFace(input.amount, input.currency)} ${input.brand} token generated for meter ${input.recipient}`,
    meterToken,
    meterUnits: kwh === null ? undefined : `${kwh} kWh`,
  }
}

function tvDelivery(
  input: DemoOrderInput,
  providerRef: string
): DemoFulfillment {
  return {
    providerRef,
    deliverySummary: `${input.planLabel} renewed on ${input.brand} (${input.recipient})`,
    confirmationCode: `TV-${pick(input.seed, ALPHANUM, 8, "tv")}`,
  }
}

function formatFace(amount: number, currency: FiatCurrency): string {
  return `${currency} ${amount.toLocaleString("en-US")}`
}

function pick(
  seed: string,
  alphabet: string,
  length: number,
  salt: string
): string {
  const bytes = bytesFromSeed(`${salt}:${seed}`, length)
  let out = ""
  for (const byte of bytes) {
    out += alphabet[byte % alphabet.length] ?? alphabet[0]
  }
  return out
}

function bytesFromSeed(seed: string, length: number): number[] {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const out: number[] = []
  for (let i = 0; i < length; i += 1) {
    hash ^= i + 1
    hash = Math.imul(hash, 16777619)
    out.push((hash >>> 24) & 0xff)
  }
  return out
}
