"use client"

import { useSyncExternalStore } from "react"

import { fulfillDemo } from "@workspace/providers/demo"
import type { Product } from "@workspace/providers/types"

import type { ProductSubCategory, StoreProduct } from "@/lib/store-catalog"

export type ClientOrderStatus = "awaiting_payment" | "holding" | "delivered"

export type ClientOrderFulfillment = {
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

export type ClientOrder = {
  id: string
  productSlug: string
  productName: string
  productImage: string
  subCategory: ProductSubCategory
  planLabel: string
  recipient: string
  giftRecipientName?: string
  giftMessage?: string
  amountNgn: number
  feeNgn: number
  totalNgn: number
  amountCkb: string
  ngnPerCkb: number
  status: ClientOrderStatus
  fiberInvoice: string
  paymentHash: string
  createdAt: string
  deliveredAt?: string
  fulfillment: ClientOrderFulfillment
}

export type ClientSavedRecipient = {
  id: string
  label: string
  productSlug: string
  productName: string
  recipient: string
  createdAt: string
}

const ORDERS_STORAGE_KEY = "fibup_store_orders_v1"
const RECIPIENTS_STORAGE_KEY = "fibup_saved_recipients_v1"

const EMPTY_ORDERS: ClientOrder[] = []
const EMPTY_RECIPIENTS: ClientSavedRecipient[] = []

const listeners = new Set<() => void>()

let cachedOrdersRaw: string | null = "__init__"
let cachedOrders: ClientOrder[] = EMPTY_ORDERS

let cachedRecipientsRaw: string | null = "__init__"
let cachedRecipients: ClientSavedRecipient[] = EMPTY_RECIPIENTS

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (
      event.key === ORDERS_STORAGE_KEY ||
      event.key === RECIPIENTS_STORAGE_KEY
    ) {
      listener()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

function readOrdersSnapshot(): ClientOrder[] {
  if (typeof window === "undefined") return EMPTY_ORDERS
  const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY)
  if (raw === cachedOrdersRaw) return cachedOrders
  cachedOrdersRaw = raw
  if (!raw) {
    cachedOrders = EMPTY_ORDERS
    return cachedOrders
  }
  try {
    const parsed = JSON.parse(raw)
    cachedOrders = Array.isArray(parsed)
      ? (parsed as ClientOrder[])
      : EMPTY_ORDERS
  } catch {
    cachedOrders = EMPTY_ORDERS
  }
  return cachedOrders
}

function readRecipientsSnapshot(): ClientSavedRecipient[] {
  if (typeof window === "undefined") return EMPTY_RECIPIENTS
  const raw = window.localStorage.getItem(RECIPIENTS_STORAGE_KEY)
  if (raw === cachedRecipientsRaw) return cachedRecipients
  cachedRecipientsRaw = raw
  if (!raw) {
    cachedRecipients = EMPTY_RECIPIENTS
    return cachedRecipients
  }
  try {
    const parsed = JSON.parse(raw)
    cachedRecipients = Array.isArray(parsed)
      ? (parsed as ClientSavedRecipient[])
      : EMPTY_RECIPIENTS
  } catch {
    cachedRecipients = EMPTY_RECIPIENTS
  }
  return cachedRecipients
}

function writeOrders(next: ClientOrder[]) {
  const serialized = JSON.stringify(next)
  cachedOrdersRaw = serialized
  cachedOrders = next
  window.localStorage.setItem(ORDERS_STORAGE_KEY, serialized)
  emitChange()
}

function writeRecipients(next: ClientSavedRecipient[]) {
  const serialized = JSON.stringify(next)
  cachedRecipientsRaw = serialized
  cachedRecipients = next
  window.localStorage.setItem(RECIPIENTS_STORAGE_KEY, serialized)
  emitChange()
}

export function useClientOrders(): ClientOrder[] {
  return useSyncExternalStore(subscribe, readOrdersSnapshot, () => EMPTY_ORDERS)
}

export function useClientSavedRecipients(): ClientSavedRecipient[] {
  return useSyncExternalStore(
    subscribe,
    readRecipientsSnapshot,
    () => EMPTY_RECIPIENTS
  )
}

function randomFromAlphabet(alphabet: string, length: number): string {
  let out = ""
  const bytes = new Uint8Array(length)
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i]! % alphabet.length]
  }
  return out
}

const BECH32_CHARS = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
const HEX_CHARS = "0123456789abcdef"
const ALPHANUM_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

function demoProduct(product: StoreProduct, planLabel: string): Product {
  switch (product.subCategory) {
    case "telco": {
      const label = planLabel.toLowerCase()
      return label.includes("gb") || label.includes("mb") ? "data" : "airtime"
    }
    case "esim":
      return "esim"
    case "gift-card":
      return "gift-card"
    case "electricity":
      return "electricity"
    case "tv":
      return "tv"
    default: {
      const exhaustive: never = product.subCategory
      throw new Error(`unsupported store product: ${String(exhaustive)}`)
    }
  }
}

function buildFulfillment(input: {
  product: StoreProduct
  planLabel: string
  recipient: string
  amountNgn: number
  seed: string
  giftRecipientName?: string
}): ClientOrderFulfillment {
  const delivered = fulfillDemo({
    product: demoProduct(input.product, input.planLabel),
    brand: input.product.shortName,
    planLabel: input.planLabel,
    recipient: input.recipient,
    amount: input.amountNgn,
    currency: "NGN",
    seed: input.seed,
    giftRecipientName: input.giftRecipientName,
  })
  return delivered
}

export function createClientOrder(input: {
  product: StoreProduct
  planLabel: string
  recipient: string
  giftRecipientName?: string
  giftMessage?: string
  amountNgn: number
  feeNgn: number
  totalNgn: number
  amountCkb: string
  ngnPerCkb: number
}): ClientOrder {
  const orderId = `FBP-${randomFromAlphabet(ALPHANUM_UPPER, 6)}`
  const fulfillment = buildFulfillment({
    ...input,
    seed: orderId,
  })
  const ckbDigits = Math.max(
    10,
    Math.round(Number(input.amountCkb.replace(/,/g, "")) || 100)
  )
  const fiberInvoice = `fibt${ckbDigits}000000001p${randomFromAlphabet(BECH32_CHARS, 176)}`
  const paymentHash = `0x${randomFromAlphabet(HEX_CHARS, 64)}`

  const order: ClientOrder = {
    id: orderId,
    productSlug: input.product.slug,
    productName: input.product.name,
    productImage: input.product.image,
    subCategory: input.product.subCategory,
    planLabel: input.planLabel,
    recipient: input.recipient,
    giftRecipientName: input.giftRecipientName,
    giftMessage: input.giftMessage,
    amountNgn: input.amountNgn,
    feeNgn: input.feeNgn,
    totalNgn: input.totalNgn,
    amountCkb: input.amountCkb,
    ngnPerCkb: input.ngnPerCkb,
    status: "awaiting_payment",
    fiberInvoice,
    paymentHash,
    createdAt: new Date().toISOString(),
    fulfillment,
  }

  const current = readOrdersSnapshot()
  writeOrders([order, ...current].slice(0, 50))
  return order
}

export function markClientOrderStatus(
  id: string,
  status: ClientOrderStatus
): ClientOrder | null {
  const current = readOrdersSnapshot()
  let updatedOrder: ClientOrder | null = null
  const next = current.map((item) => {
    if (item.id !== id) return item
    updatedOrder = {
      ...item,
      status,
      deliveredAt:
        status === "delivered"
          ? (item.deliveredAt ?? new Date().toISOString())
          : item.deliveredAt,
    }
    return updatedOrder
  })
  if (updatedOrder) {
    writeOrders(next)
  }
  return updatedOrder
}

export function saveClientRecipient(input: {
  label: string
  productSlug: string
  productName: string
  recipient: string
}): ClientSavedRecipient {
  const item: ClientSavedRecipient = {
    id: `REC-${randomFromAlphabet(ALPHANUM_UPPER, 6)}`,
    label: input.label.trim(),
    productSlug: input.productSlug,
    productName: input.productName,
    recipient: input.recipient.trim(),
    createdAt: new Date().toISOString(),
  }
  const current = readRecipientsSnapshot().filter(
    (entry) =>
      !(
        entry.productSlug === item.productSlug &&
        entry.recipient === item.recipient
      )
  )
  writeRecipients([item, ...current].slice(0, 20))
  return item
}

export function deleteClientRecipient(id: string): void {
  const current = readRecipientsSnapshot()
  writeRecipients(current.filter((entry) => entry.id !== id))
}

const DEMO_CUSTOMERS = [
  {
    name: "Adebisi Olumide",
    address: "14 Adeola Odeku St, Victoria Island, Lagos",
  },
  {
    name: "Chinedu Okafor",
    address: "22 Admiralty Way, Lekki Phase 1, Lagos",
  },
  {
    name: "Zainab Bello",
    address: "8 Aminu Kano Crescent, Wuse II, Abuja",
  },
  {
    name: "Tunde Bakare",
    address: "41 Allen Avenue, Ikeja, Lagos",
  },
] as const

export function simulateRecipientLookup(
  product: StoreProduct,
  identifier: string
): {
  valid: boolean
  customerName?: string
  detail?: string
  message?: string
} {
  const clean = identifier.trim()
  if (!/^\d{10,16}$/.test(clean)) {
    return {
      valid: false,
      message: "Enter a valid 10 to 16 digit meter or smartcard number.",
    }
  }
  const sum = clean
    .split("")
    .reduce((acc, ch) => acc + (Number.parseInt(ch, 10) || 0), 0)
  const customer = DEMO_CUSTOMERS[sum % DEMO_CUSTOMERS.length]!
  if (product.subCategory === "electricity") {
    return {
      valid: true,
      customerName: customer.name,
      detail: `${customer.address} · ${product.shortName}`,
    }
  }
  return {
    valid: true,
    customerName: customer.name,
    detail: `Active ${product.shortName} account · Smartcard ${clean}`,
  }
}
