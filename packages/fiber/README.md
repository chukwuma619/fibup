# @workspace/fiber

Typed JSON-RPC client for a Fiber `fnn` node bound to localhost. A hold invoice is `new_invoice` with `payment_hash` and no `payment_preimage`. The preimage stays with the caller.

## Tests

From the repo root:

```bash
bun test packages/fiber
```

`bun run typecheck` in this package checks the client. No node is required.

## Hold-invoice spike

Start a testnet `fnn` with its RPC on `http://127.0.0.1:8227` (override with `FIBER_RPC_URL`). Do not expose that port.

```bash
bun scripts/hold-spike.ts create
# Pay the printed invoice_address from Fiber Studio, then:
bun scripts/hold-spike.ts wait
bun scripts/hold-spike.ts settle
```

Run it a second time with `cancel` instead of `settle` after `Received`. `cancel` fails the Studio payment and leaves the balance unchanged. `settle` is the pay-on-delivery path.

`create` writes `scripts/.hold-spike-state.json`. That file is gitignored and holds the preimage. The preimage is printed only after a successful settle.

Defaults: currency `Fibt`, amount `100000000` shannons (1 CKB, `FIBER_SPIKE_AMOUNT_SHANNONS`), hash `ckb_hash`. If settle returns a hash mismatch, create again with `FIBER_HASH_ALGORITHM=sha256`.

Invoice `expiry` is 4500 seconds and `final_expiry_delta` is 4 hours (`14400000` ms). The Fiber RPC README still says the minimum delta is 16 hours; the node enforces 160 minutes, which is too tight to omit the 4-hour delta.
