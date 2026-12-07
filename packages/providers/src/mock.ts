import { assertPurchaseInput } from "./types.js"
import type { Provider, PurchaseInput, PurchaseResult } from "./types.js"

type Kind = PurchaseResult["kind"]

type Attempt = {
  kinds: Kind[]
  index: number
  recipient: string
  scenario: string
  input: PurchaseInput
}

const SANDBOX_NUMBERS: Record<string, { kind: Kind; scenario: string }> = {
  "08011111111": { kind: "delivered", scenario: "success" },
  "201000000000": { kind: "pending", scenario: "pending" },
  "300000000000": { kind: "pending", scenario: "timeout" },
  "400000000000": { kind: "pending", scenario: "no-response" },
  "500000000000": { kind: "pending", scenario: "unexpected" },
}

export type MockProviderOptions = {
  outcomes?: Record<string, Kind | Kind[]>
}

export class MockProvider implements Provider {
  readonly #outcomes = new Map<string, Kind[]>()
  readonly #attempts = new Map<string, Attempt>()

  constructor(options: MockProviderOptions = {}) {
    for (const [recipient, outcome] of Object.entries(options.outcomes ?? {})) {
      this.#outcomes.set(normalizeRecipient(recipient), asKinds(outcome))
    }
  }

  async purchase(input: PurchaseInput): Promise<PurchaseResult> {
    assertPurchaseInput(input)
    const recipient = normalizeRecipient(input.recipient)
    const configured = this.#outcomes.get(recipient)
    const preset = SANDBOX_NUMBERS[recipient]
    const kinds = configured ?? [preset?.kind ?? "failed"]
    const scenario = configured ? "override" : (preset?.scenario ?? "failed")
    const attempt: Attempt = {
      kinds,
      index: 0,
      recipient,
      scenario,
      input: snapshot(input),
    }
    const kind = take(attempt, false)
    this.#attempts.set(input.requestId, attempt)
    return mockResult(kind, attempt)
  }

  async requery(requestId: string): Promise<PurchaseResult> {
    if (typeof requestId !== "string" || requestId.trim() === "") {
      throw new Error("requestId is required")
    }
    const attempt = this.#attempts.get(requestId)
    if (!attempt) {
      return {
        kind: "pending",
        ref: requestId,
        raw: {
          provider: "mock",
          requestId,
          reason: "unknown-request",
        },
      }
    }
    return mockResult(take(attempt, true), attempt)
  }
}

export function normalizeRecipient(recipient: string): string {
  const compact = recipient.replace(/[\s-]/g, "")
  const digits = compact.startsWith("+") ? compact.slice(1) : compact
  if (/^234\d{10}$/.test(digits)) {
    return `0${digits.slice(3)}`
  }
  return compact
}

function asKinds(outcome: Kind | Kind[]): Kind[] {
  const kinds = Array.isArray(outcome) ? outcome : [outcome]
  if (kinds.length === 0) {
    throw new Error("outcome list must not be empty")
  }
  for (const kind of kinds) {
    assertKind(kind)
  }
  return kinds
}

function assertKind(kind: Kind): void {
  switch (kind) {
    case "delivered":
    case "pending":
    case "failed":
      return
    default: {
      const exhaustive: never = kind
      throw new Error(
        `outcome must be delivered, pending, or failed: ${String(exhaustive)}`
      )
    }
  }
}

function take(attempt: Attempt, advance: boolean): Kind {
  const last = attempt.kinds.length - 1
  const index = advance ? Math.min(attempt.index + 1, last) : attempt.index
  attempt.index = index
  const kind = attempt.kinds[index]
  if (kind === undefined) {
    throw new Error("outcome list must not be empty")
  }
  return kind
}

function snapshot(input: PurchaseInput): PurchaseInput {
  return {
    requestId: input.requestId,
    product: input.product,
    network: input.network,
    recipient: input.recipient,
    amountNgn: input.amountNgn,
    ...(input.variationCode !== undefined
      ? { variationCode: input.variationCode }
      : {}),
  }
}

function mockResult(kind: Kind, attempt: Attempt): PurchaseResult {
  return {
    kind,
    ref: attempt.input.requestId,
    raw: {
      provider: "mock",
      requestId: attempt.input.requestId,
      product: attempt.input.product,
      network: attempt.input.network,
      recipient: attempt.recipient,
      amountNgn: attempt.input.amountNgn,
      variationCode: attempt.input.variationCode ?? null,
      status: kind,
      scenario: attempt.scenario,
    },
  }
}
