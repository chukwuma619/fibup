# Test & Verification Report

All automated checks run across the monorepo without external network dependencies using `MockProvider` and an in-memory/PGlite Postgres + mock Fiber RPC harness (`apps/worker/test/support.ts`).

## Suite Summary (`23/23` Automated Tests Passing)

| Package                | Command                            | Tests     | Coverage Focus                                                                                                                                     |
| ---------------------- | ---------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@workspace/db`        | `bun test packages/db/test`        | `1 pass`  | Web role column projection excludes encrypted preimage secrets                                                                                     |
| `@workspace/fiber`     | `bun test packages/fiber/test`     | `4 pass`  | `ckb_hash`/`sha256` verification, `new_invoice` hold params & `MIN_FINAL_EXPIRY_DELTA_MS`, preimage mismatch guard, inbound channel liquidity math |
| `@workspace/pricing`   | `bun test packages/pricing/test`   | `3 pass`  | CoinGecko + Binance `<=5%` divergence gate, 2% spread + shannon ceiling rounding, 7-day tick cache window, `<=5s` clock skew tolerance             |
| `@workspace/providers` | `bun test packages/providers/test` | `4 pass`  | Deterministic `MockProvider` phone/meter/smartcard/eSIM/gift-card fixtures, idempotent purchase replay, transient gateway error classification     |
| `@workspace/worker`    | `bun test apps/worker/test`        | `11 pass` | Full order state machine & money-safety invariants (detailed below)                                                                                |

## Worker Money-Safety Proof Matrix (`apps/worker/test/worker.test.ts`)

1. **`creates hold invoice off-node and binds preimage encryption with per-order AAD and 16-byte GCM tag`** — Proves preimages never leave the worker on `new_invoice` and AES-256-GCM ciphertext is bound to `order.id`.
2. **`settles only after provider delivers and Fiber is Paid, upgrading fallback ref and dropping ciphertext`** — Proves `settle_invoice` executes strictly post-delivery and wipes encrypted preimage bytes after settlement.
3. **`refunds failed top-ups and invalid provider errors without settling`** — Proves `MockProvider` failures cancel the hold invoice (`cancel_invoice`) with zero capture.
4. **`cancels expired unpaid/orphaned invoices and refunds late payments`** — Proves stale quotes are proactively cancelled and late incoming HTLCs are refunded without calling the provider.
5. **`recovers provider timeout across Africa/Lagos midnight via requery`** — Proves `request_id` idempotency survives day boundaries without double-charging.
6. **`captures an unresolved vend at the hold deadline and settles once the provider confirms`** — Proves hold-deadline safety transitions unresolved vends to `reconciling` and attaches delivery artifacts on late confirmation.
7. **`surfaces settlement failure cleanly if Fiber cancelled the hold before settle`** — Proves clean error handling if an HTLC expired on-chain before `settle_invoice`.
8. **`holds scheduled top-ups past quote expiry until deliverAt and settles cleanly`** — Proves scheduled delivery locks held funds safely past the 10-minute quote TTL until `deliver_at`.
9. **`refunds an explicit provider failure at the deadline and records a make-good after capture`** — Proves explicit deadline failure refunds cleanly while post-capture failure flags a merchant float reconciliation.
10. **`keeps a prepaid meter pending until a token exists`** — Proves prepaid electricity refuses to settle without a 20-digit meter token.
11. **`caps order amount, open holds per payer, and open holds per recipient`** — Proves `MAX_ORDER_AMOUNT_NGN`, `MAX_OPEN_HOLDS_PER_PAYER`, and `MAX_OPEN_HOLDS_PER_RECIPIENT` enforcement.

## Build & Static Verification

- `bun run format:check` — Prettier formatting check across all tracked source and docs.
- `bun run typecheck` — Strict `tsc --noEmit` across all 6 workspace packages (`@workspace/db`, `@workspace/fiber`, `@workspace/pricing`, `@workspace/providers`, `@workspace/worker`, `web`).
- `bun run lint` — ESLint + React Compiler rules (`0` errors, `0` warnings).
- `bun run build` — Next.js 16 Turbopack production build for all App Router pages and API routes.

## Testnet Verification Paths (Manual / Live)

- **Hold-invoice CLI spike:** `bun run hold-spike create` → pay from Fiber Studio → `wait` → `settle` (or `cancel`) against live `fnn`.
- **HTTP 402 agent demo:** `bun run agent-402` runs live `POST /api/402/topup`, `dryRunPayment` fee preview, `sendInvoicePayment`, and `ckb_hash(revealedPreimage) === paymentHash` verification.
- **Note on fulfillment:** All deliveries currently use `MockProvider` (no external telco/utility aggregator credentials are wired in the hackathon build).
