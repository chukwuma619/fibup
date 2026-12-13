# @workspace/fiber

Typed JSON-RPC client for a Fiber `fnn` node. A hold invoice is `new_invoice` with `payment_hash` and no `payment_preimage`. The preimage stays with the caller.

`ckb_hash` is blake2b-256 with personalization `ckb-default-hash`. `sha256` is the other algorithm the node accepts.

Invoice `expiry` defaults to 75 minutes and only stops a new payment while the invoice is `Open`. `final_expiry_delta` defaults to 4 hours. A release build rejects anything under 160 minutes, and it fails a held TLC once that TLC is inside the 160-minute safety window, so the usable hold is about 79 minutes. Fiber does not end a `Received` hold when the invoice expiry passes.

`FiberClient` exposes `dryRunPayment`, `sendInvoicePayment`, and `sendKeysend` alongside hold-invoice helpers (`newHoldInvoice`, `settleHoldInvoice`, `cancelInvoice`). On `dryRunPayment`, a release node returns the fee and omits route hops; a debug node may include `routers`, which this client counts.

The RPC URL is an argument. This package does not read the environment.

```bash
bun test packages/fiber/test
```
