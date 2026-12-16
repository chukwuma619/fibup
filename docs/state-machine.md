# Order & Hold-Invoice State Machine

Fibup coordinates two independent tracks per order in Postgres (`packages/db/src/schema/orders.ts`) inside `apps/worker/src/runner.ts`:

1. **`status` + `fiber_status`:** Fiber hold-invoice lifecycle (`Open` → `Received` [held in flight] → `Paid` or `Cancelled` / `Expired`).
2. **`provider_status`:** Fulfillment lifecycle (`waiting` → `purchasing` → `pending` → `delivered` or `failed`) via `MockProvider` (`packages/providers/src/mock.ts`).

## State Diagram

```mermaid
stateDiagram-v2
  [*] --> creating_invoice: POST /api/orders or /api/402/topup
  creating_invoice --> awaiting_payment: Worker mints hold invoice (payment_hash only)
  awaiting_payment --> expired: Unpaid past quote_expires_at (10m)
  awaiting_payment --> refunded: Late HTLC arrives after quote_expires_at (cancel_invoice)
  awaiting_payment --> purchasing: HTLC Received & deliver_at reached
  purchasing --> settling: Provider delivered (and meter token present if prepaid)
  purchasing --> refunding: Provider failed or invalid error
  purchasing --> reconciling: Hold deadline hit while vend still pending
  settling --> delivered: settle_invoice(preimage) -> Fiber Paid
  settling --> settling: Fiber expired/cancelled before settle (manual reconciliation)
  refunding --> refunded: cancel_invoice -> Fiber Cancelled
  reconciling --> reconciling: settle_invoice(preimage) -> Paid; requerying requestId
  reconciling --> delivered: Late provider confirmation
```

## Worker Pass & Transition Rules

Each `runOnce` pass in `apps/worker/src/runner.ts` executes in deterministic order:

| Job                    | Target State                                                                                         | Action                                                                                                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createInvoices`       | `creating_invoice`                                                                                   | Generates 32-byte random preimage, encrypts with AES-256-GCM (`order.id` AAD) in worker-only `order_secrets`, calls `new_invoice` with `payment_hash` only                                                                  |
| `expireUnpaidOrders`   | `creating_invoice` / `awaiting_payment` past `quote_expires_at` (`Open`)                             | Calls `cancel_invoice`, marks `expired`                                                                                                                                                                                     |
| `watchAwaitingPayment` | `awaiting_payment` where `get_invoice` returns `Received`                                            | If past `quote_expires_at` → immediate `cancel_invoice` (`refunded`); if scheduled `deliver_at` is in future → hold until `deliver_at`; otherwise stamp `request_id` (`Africa/Lagos`) and call `MockProvider.purchase`      |
| `requeryPurchasing`    | `purchasing` before `hold_deadline_at`                                                               | Requeries `MockProvider` with the exact same `request_id` (exponential backoff)                                                                                                                                             |
| `enforceDeadlines`     | `awaiting_payment` / `purchasing` / `settling` / `refunding` / `reconciling` past `hold_deadline_at` | No `request_id` → `cancel_invoice`; explicit `failed` or crash-recovery `invalid` → `cancel_invoice`; unresolved submitted vend → `beginCapture` (`reconciling`) + `settle_invoice`; late `settling`/`reconciling` recovery |
| `settlePending`        | `settling`                                                                                           | Calls `settle_invoice(payment_hash, preimage)`, confirms `Paid`, saves `revealed_preimage`, deletes the `order_secrets` row, marks `delivered`                                                                              |
| `finishRefunds`        | `refunding`                                                                                          | Calls `cancel_invoice`, deletes the `order_secrets` row, marks `refunded`                                                                                                                                                   |
| `reconcileCaptured`    | `reconciling` (`Paid`)                                                                               | Requeries same `request_id` (up to `20` attempts); attaches `provider_ref` / `provider_token` on late delivery or records float make-good on late failure                                                                   |
| `processDemoBuyer`     | `awaiting_payment` (optional)                                                                        | Runs `dry_run` route fee preview (`demo_dry_run_fee_shannons`) and sends capped testnet payment when `demo_pay_status` is `"requested"` (cooldown tracked via `demo_pay_requested_at`)                                      |

## Hold-Window & Safety Constants

| Constant                     | Value                 | Purpose                                                                       |
| ---------------------------- | --------------------- | ----------------------------------------------------------------------------- |
| `QUOTE_TTL_MS`               | `10 minutes`          | Quote lock window before unpaid invoices expire                               |
| `INVOICE_EXPIRY_SECONDS`     | `4500` (`75 minutes`) | Fiber `new_invoice` expiry while `Open`                                       |
| `FINAL_EXPIRY_DELTA_MS`      | `4 hours`             | Hold TLC finality window (`MIN_FINAL_EXPIRY_DELTA_MS` is `160m`)              |
| `TLC_SAFETY_MS`              | `~161 minutes`        | Release node safety cutoff (`160m` + `60s` channel check)                     |
| `MAX_SAFE_HOLD_MS`           | `59 minutes`          | `4h − ~161m − 20m` buffer (`DEFAULT_HOLD_DEADLINE_MS = 5m`)                   |
| `MAX_SCHEDULE_LEAD_MS`       | `50 minutes`          | Max scheduled `deliver_at` lead time inside safe hold window                  |
| `MAX_ORDER_AMOUNT_USD_CENTS` | `15,000` (`$150`)     | Single-order USD-equivalent risk cap (`packages/db/src/limits.ts`)            |
| `MAX_OPEN_HOLDS_PER_PAYER`   | `3`                   | Concurrent open hold cap per session (`1` per recipient)                      |
| `MAX_OPEN_ANONYMOUS_HOLDS`   | `10`                  | Concurrent open hold cap shared by session-less checkout and keyless HTTP 402 |

## Simulated Provider Fixtures (`MockProvider`)

`MockProvider` returns deterministic outcomes for testing settlement, retries, and auto-refunds:

- **Airtime & Data:** `08011111111` → `delivered`; `201000000000` → `pending` (triggers hold-deadline capture/reconciliation); `300000000000` / `400000000000` / `500000000000` → transient retry errors (`timeout` / `no_response` / `unexpected`); any other valid number → `failed` (triggers `cancel_invoice` auto-refund).
- **Electricity:** `1111111111111` (prepaid, returns 20-digit meter token) & `1010101010101` (postpaid) → `delivered`; others → `failed`.
- **TV:** `1212121212` → `delivered`; others → `failed`.
- **eSIM & Gift Cards:** Any valid email → `delivered` with mock eSIM QR/SM-DP+ activation code or voucher code.
