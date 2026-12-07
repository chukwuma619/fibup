# Fibup

Pay-on-delivery airtime, data, electricity and TV top-ups, paid in CKB over [Fiber Network](https://github.com/nervosnetwork/fiber).

Fibup is a product for the Nervos Community Catalyst "Show Me the Use Case" Fiber hackathon (deadline 18 Dec 2026 23:59 UTC). You pay with your own Fiber wallet — [Fiber Studio](https://getfiberstudio.com) and Studio LSP are the recommended pair. Fibup never holds your keys and does not hide the fact that you are paying in crypto.

## The problem

Most airtime checkouts take your money first and hope the top-up works. If the provider fails, you wait on a refund, get store credit, or lose the payment. Lightning-style payments cannot be reversed once they settle, so a merchant that settles before delivery cannot give you the money back.

Fibup inverts that. Your payment is **held in flight** at Fibup's Fiber node. The top-up is attempted only after the payment is held. If delivery is confirmed, Fibup settles and the funds move. If delivery fails, times out, or is still unclear at the deadline, Fibup cancels the invoice and the payment fails back to you automatically.

## Why Fibup

### The gap in the market

The incumbent crypto top-up store, Bitrefill, states in its own docs that Lightning payments cannot be refunded because they settle instantly; failed orders are compensated with store credit within 30 days. Fibup's hold invoice removes that problem at the protocol level: the buyer's money only moves once delivery is confirmed, and a failed top-up refunds itself in the same payment. That atomic refund is Fibup's core edge. It can be copied by others in time, so the long-term moat is the network described below, not the refund alone.

### Demand

- Prepaid top-ups are a large, repeat-purchase market: Ding reports about 65 million top-ups a year for 18 million customers, and Reloadly covers 800+ operators in 170+ countries.
- Nigeria received about $21.3 billion in remittances in 2024, and surveys find that between 36% and 90% of migrant groups send airtime home. "Top up family" pay-for-me links turn Fibup into a diaspora product: value delivered to a phone in seconds, earmarked for what the family needs.
- Airtime, data and electricity are bought again and again, so retention (repeat purchases per user per month) is the metric that matters, not sign-ups.

### How Fibup earns

- A 2% spread on each quote, plus the reseller commission the provider pays.
- Nigerian airtime resellers earn about 2–3% (VTpass 2–3%, Paybeta 2.25–2.5%, NivoltPay 2.5–3.5%; OPay agents 3–4.5% on airtime and 2% on bills). Bills carry thinner margins.
- Worked example (estimate, not data): a $5 order at 3% earns about $0.15, so 1,000 orders a day is roughly $4,500 a month. Airtime alone is a modest business; the venture case rests on volume through agents and on becoming a spend layer.

### Where it goes: from checkout to network

- **Agent and point-of-sale network.** Neighbourhood agents and POS operators resell top-ups and bills to customers, earning the commission and settling over Fiber. Agent networks are how airtime and bills are already sold at scale in emerging markets: in Indonesia, BRI's AgenBRILink had about 1.19 million agents selling phone credit and electricity in 2025.
- **Spend layer for Fiber apps.** Any Fiber app that pays users in CKB (earnings, rewards, payouts) can let them spend it on airtime, data and bills through Fibup, giving CKB everyday utility.
- **Agent-native payments.** The HTTP 402 endpoint lets AI agents and other apps buy top-ups programmatically and pay only on delivery.
- **More markets and products.** Gift cards, eSIMs, bulk top-ups for businesses paying staff data, and RUSD-denominated pricing to remove CKB price swings.

### Why Fiber specifically

| Fiber feature                                                                         | How Fibup uses it                                                                               |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Hold invoices (`new_invoice` with `payment_hash`, `settle_invoice`, `cancel_invoice`) | Pay-on-delivery and automatic refunds                                                           |
| Payment preimage                                                                      | Cryptographic receipt: `hash(preimage) == payment_hash` proves the order was paid and delivered |
| Multi-hop routing and `send_payment` `dry_run`                                        | Payments route across the network with a fee preview before paying                              |
| Keysend                                                                               | CKB cashback to buyers (stretch)                                                                |
| UDT channels (RUSD)                                                                   | Stable pricing (roadmap)                                                                        |

## How it works

1. **Quote.** You pick a Nigerian number and an airtime or data amount in naira. Fibup quotes a CKB amount from CoinGecko's CKB/NGN rate, cross-checks it against Binance `CKBUSDT`, and adds a 2% spread. The commercial quote is locked for 10 minutes. Testnet CKB has no market price; the quote uses the mainnet rate and is labelled as such.
2. **Hold invoice.** Fibup generates a 32-byte preimage and keeps it on the server. It creates a Fiber invoice with only the `payment_hash` (and no `payment_preimage`). That is a hold invoice: the node can accept the payment and hold it, but it cannot settle until it learns the preimage.
3. **You pay.** Copy the invoice string into your Fiber wallet (Fiber Studio → Send Payment) and pay it. A held payment shows as **Inflight** in the wallet. That is expected.
4. **Delivery.** Once the Fibup node sees the invoice as `Received` (an HTLC has arrived and is held), the worker calls the top-up provider (VTpass sandbox in the demo).
5. **Settle or refund.**
   - If the provider confirms delivery, Fibup calls `settle_invoice` with the preimage. The HTLC settles, the invoice becomes `Paid`, and the receipt can show the preimage so you can check `hash(preimage) == payment_hash`.
   - If the provider fails, or the attempt is still pending at the deadline, Fibup calls `cancel_invoice`. The HTLC fails back. Your wallet should show a failed payment and an unchanged balance.

### Timing

| Setting              | Value                     | Notes                                                                           |
| -------------------- | ------------------------- | ------------------------------------------------------------------------------- |
| Invoice `expiry`     | 75 minutes (4500 seconds) | Also caps how long a payment can be held                                        |
| `final_expiry_delta` | 4 hours                   | Fiber's release-build minimum is 160 minutes, not the README's stale "16 hours" |
| Usable hold window   | about 79 minutes          | Roughly `final_expiry_delta` minus ~161 minutes                                 |
| Quote lock           | 10 minutes                | Enforced in Fibup, not by the invoice expiry                                    |

Receiving a payment needs inbound liquidity on the Fibup node (a channel whose remote side has funds). Bind the Fiber RPC to localhost; never expose it.

```mermaid
sequenceDiagram
  actor Buyer
  participant Web as Fibup web
  participant Worker as Fibup worker
  participant Fnn as Fibup fnn node
  participant Wallet as Buyer's Fiber wallet
  participant Provider as Top-up provider

  Buyer->>Web: Request airtime or data quote (NGN)
  Web->>Worker: Create order
  Worker->>Worker: Quote CKB, generate preimage (stays server-side)
  Worker->>Fnn: new_invoice with payment_hash only
  Fnn-->>Web: Hold invoice
  Web-->>Buyer: Invoice string (copy into wallet)
  Buyer->>Wallet: Pay invoice (e.g. Fiber Studio)
  Wallet->>Fnn: HTLC (held; wallet shows Inflight)
  Fnn-->>Worker: get_invoice status Received
  Worker->>Provider: purchase (only after funds are held)
  alt Delivery confirmed
    Provider-->>Worker: delivered
    Worker->>Fnn: settle_invoice(preimage)
    Fnn-->>Wallet: Settled (Paid)
    Worker-->>Buyer: Receipt with payment hash and preimage
  else Failed, timeout, or still unclear at the deadline
    Provider-->>Worker: failed or still pending
    Worker->>Fnn: cancel_invoice
    Fnn-->>Wallet: Refund (HTLC fails back)
  end
```

The diagram is the intended product flow. The worker, order API, and checkout UI are not built yet; today you can exercise the hold/settle/cancel path with the CLI spike against a local `fnn`.

## Features

Fibup is more than "pay for airtime with CKB". These are the features planned for the hackathon, grouped by priority. Status is kept current as steps land.

### Core (in scope for the submission)

| Feature                              | What it does                                                                                                                                                                  | Status                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Pay-on-delivery hold invoices        | Payment is held in flight and settles only after the provider confirms delivery; failures refund automatically                                                                | Fiber client built; worker planned |
| Preimage-backed receipts             | Every receipt shows the payment hash and the revealed preimage, so anyone can verify `hash(preimage) == payment_hash` as cryptographic proof the order was paid and delivered | Planned                            |
| Multi-hop routing with fee preview   | Payments route through another testnet node, not just a direct channel; the UI previews the routing fee with `send_payment` `dry_run` before you pay                          | Planned                            |
| "Top up family" pay-for-me links     | Someone in Nigeria creates a request link for a number and amount; a relative anywhere pays it from their own Fiber wallet (the diaspora use case)                            | Planned                            |
| Saved recipients and one-tap reorder | Store frequent numbers and repeat a past top-up in one tap                                                                                                                    | Planned                            |
| Evidence pack                        | API docs, order state machine, threat model, test report, and a unit-economics sheet for judges                                                                               | Planned                            |

### Plus (also in scope for the submission)

| Feature                  | What it does                                                                                                                                                                                                               | Status  |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Electricity and TV bills | Pay Nigerian electricity (prepaid meters) and TV subscriptions; the provider processes asynchronously, then the meter token or confirmation appears on the receipt. The hold invoice settles only once the token is issued | Planned |
| HTTP 402 for AI agents   | An API endpoint that answers `402 Payment Required` with a Fiber hold invoice, so an AI agent can buy a top-up or bill programmatically and only pay on delivery                                                           | Planned |
| Scheduled top-ups        | Pay now, deliver at a chosen time later. Delivery must fall inside the hold window (minutes to hours, not days), so near-term scheduling uses one long hold invoice                                                        | Planned |

### Stretch

- Gift cards (Reloadly as a second provider adapter).
- CKB cashback sent to the buyer by keysend.

### Beyond the hackathon

Agent and POS reseller network, bulk business top-ups, RUSD-denominated pricing, recurring top-ups (once Fiber has a pre-authorisation primitive), and Fibup as a spend sink other Fiber apps can plug into.

## Architecture

Monorepo (`chukwuma619/fibup`), Bun workspaces + Turborepo.

| Path                    | Role                                                                                          | Status                                            |
| ----------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `apps/web`              | Next.js 16 App Router + shadcn/ui                                                             | Scaffold only (starter page, not the checkout UI) |
| `apps/worker`           | Order state machine; the only process that talks to `fnn` and the provider or holds preimages | Planned                                           |
| `packages/fiber`        | Typed Fiber JSON-RPC client and hold-invoice helpers                                          | Built                                             |
| `packages/pricing`      | CKB→NGN quotes (CoinGecko + Binance cross-check, 2% spread, 10-minute TTL)                    | Built                                             |
| `packages/providers`    | `Provider` interface, `MockProvider`, VTpass sandbox adapter                                  | Built                                             |
| `scripts/hold-spike.ts` | CLI to create, wait, settle, or cancel a hold invoice against a local/testnet `fnn`           | Built                                             |
| Postgres / Neon schema  | Orders, encrypted preimage at rest                                                            | Planned                                           |

`apps/web` must never call `fnn` or see the preimage. API routes will only create an order row and read status; the worker will own settlement.

## Tech stack

- [Bun](https://bun.sh) `1.2.15` (see `packageManager` in the root `package.json`; do not use pnpm or npm)
- [Turborepo](https://turbo.build)
- TypeScript, Node `>=20.9.0`
- Next.js 16 (App Router) and shadcn/ui for the web app
- Fiber Network `fnn` on testnet (currency `Fibt`) for payments
- VTpass sandbox for airtime/data in the demo (a `MockProvider` is available when the sandbox is down)

## Development

```bash
bun install

bun run dev          # turbo dev (starts apps/web)
bun run build
bun run lint
bun run format
bun run format:check
bun run typecheck
bun run test

bun test packages/fiber
bun test packages/pricing
bun test packages/providers
```

Hold-invoice spike (needs a running testnet `fnn` with RPC on localhost, inbound liquidity, and Fiber Studio to pay):

```bash
bun run hold-spike create    # or: bun scripts/hold-spike.ts create
# Pay the printed invoice_address from Fiber Studio, then:
bun scripts/hold-spike.ts wait
bun scripts/hold-spike.ts settle
# Second run: create, pay, wait, then `cancel` instead of `settle`
```

Defaults: `FIBER_RPC_URL=http://127.0.0.1:8227`, currency `Fibt`, amount 1 CKB, hash `ckb_hash`. If settle returns a hash mismatch, create again with `FIBER_HASH_ALGORITHM=sha256`. The preimage is written to `scripts/.hold-spike-state.json` (gitignored) and printed only after a successful settle. See `packages/fiber/README.md`.

## Environment variables

`.env*` files are gitignored. Do not commit secrets.

Used today (hold-invoice spike):

```
FIBER_RPC_URL=http://127.0.0.1:8227
FIBER_CURRENCY=Fibt
FIBER_SPIKE_AMOUNT_SHANNONS=100000000
FIBER_HASH_ALGORITHM=ckb_hash
```

Planned for the worker and hosted app (not read by the packages yet):

```
DATABASE_URL=
APP_SECRET=                  # 32-byte hex; encrypts preimages at rest
VTPASS_BASE_URL=https://sandbox.vtpass.com/api
VTPASS_API_KEY=
VTPASS_PUBLIC_KEY=
VTPASS_SECRET_KEY=
VTPASS_WEBHOOK_SECRET=
QUOTE_SPREAD=0.02
QUOTE_TTL_SECONDS=600
HOLD_FINAL_EXPIRY_MS=14400000
INVOICE_EXPIRY_SECONDS=4500
DEMO_MODE=true
```

The VTpass adapter takes keys as constructor arguments; it does not read the environment itself.

## Status and roadmap

Hackathon deadline: Fri 18 Dec 2026 23:59 UTC (Sat 19 Dec, 00:59 Africa/Lagos). Feature freeze target: 15 Dec; submit by 17 Dec.

Already in the repo: Fiber hold-invoice client and CLI spike, CKB/NGN pricing, and the provider interface with a mock plus a VTpass sandbox adapter (tests do not call the live sandbox).

Still to build: Postgres schema with encrypted preimages, the worker state machine, checkout UI (quote, invoice copy/QR, status polling, receipt), saved recipients, pay-for-me links, docs, and the demo video. Also in scope: electricity and TV bills, an HTTP 402 endpoint for AI agents, and scheduled top-ups. Stretch: gift cards and CKB cashback.

## What is mocked or sandboxed

Be explicit in demos and in judging materials:

- **Payments** are Fiber **testnet** CKB (`Fibt`), quoted at the mainnet CKB price.
- **Top-ups** use the VTpass **sandbox** (or `MockProvider` if the sandbox is down). Sandbox numbers: `08011111111` forces success, `201000000000` stays pending, any other number fails. This is not a live telco top-up.
- **Fibup is a trusted merchant** for the hold: the node settles or cancels based on the provider result. Buyers still pay from their own wallet.

## Credits

Fibup is a **new** hackathon project, not a fork of [FiberFlow](https://github.com/chukwuma619/fiberflow) or [Twine](https://github.com/chukwuma619/twine). Eligibility requires a new repo; small utilities may be copied with attribution. If a later change adapts code from those projects, name the file and the source here. The Fiber client and pricing package in this repo were written for Fibup.

Buyers are expected to use a Fiber wallet they control. [Fiber Studio](https://getfiberstudio.com) and Studio LSP, by the same author, are recommended and are separate repositories.

Payments run on [Fiber Network](https://github.com/nervosnetwork/fiber) (`fnn`).

## License

License to be decided. This repository is private during the hackathon and will be shared with the judges as required.
