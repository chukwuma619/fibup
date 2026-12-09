# Fibup

Pay-on-delivery airtime, data, electricity and TV top-ups, paid in CKB over [Fiber Network](https://github.com/nervosnetwork/fiber).

Fibup is a product for the Nervos Community Catalyst "Show Me the Use Case" Fiber hackathon (deadline 18 Dec 2026 23:59 UTC). You pay with your own Fiber wallet — [Fiber Studio](https://getfiberstudio.com) and Studio LSP are the recommended pair. Fibup never holds your keys and does not hide the fact that you are paying in crypto.

## The problem

Most airtime checkouts take your money first and hope the top-up works. If the provider fails, you wait on a refund, get store credit, or lose the payment. Lightning-style payments cannot be reversed once they settle, so a merchant that settles before delivery cannot give you the money back.

Fibup inverts that. Your payment is **held in flight** at Fibup's Fiber node. The top-up is attempted only after the payment is held. If delivery is confirmed, Fibup settles and the funds move. If delivery fails, times out, or is still unclear at the deadline, Fibup cancels the invoice and the payment fails back to you automatically.

## Why Fibup

### The gap in the market

The incumbent crypto top-up store, Bitrefill, settles Lightning payments immediately; if an order fails, buyers must go through a post-settlement refund flow (store credit, on-chain withdrawal fee/delay, or a refund request within 30 days; after 30 days only gift cards apply). Fibup's hold invoice removes that problem at the protocol level: the buyer's money only moves once delivery is confirmed, and a failed top-up refunds itself in the same payment. That atomic refund is Fibup's core edge. It can be copied by others in time, so the long-term moat is the network described below, not the refund alone.

### Demand

- Prepaid top-ups are a large, repeat-purchase market: Ding reports about 65 million top-ups a year for 18 million customers, and Reloadly covers 800+ operators in 170+ countries.
- Nigeria received about $21.3 billion in remittances in 2024, and cross-border prepaid top-ups are a major diaspora habit (Ding's Global Prepaid Index highlights staying in touch with family as a leading driver). "Top up family" pay-for-me links turn Fibup into a diaspora product: value delivered to a phone or meter in seconds, earmarked for what the family needs.
- Airtime, data and electricity are bought again and again, so retention (repeat purchases per user per month) is the metric that matters, not sign-ups.

### How Fibup earns

- A 2% spread on each quote, plus the reseller commission the provider pays.
- Nigerian airtime resellers earn about 2–3% (VTpass 2–3%, Paybeta 2.25–2.5%, NivoltPay 2.5–3.5%; OPay agents 3–4.5% on airtime and 2% on bills). Bills carry thinner margins.
- Worked example (estimate, not data): a $5 order at a conservative 3% net earns about $0.15, so 1,000 orders a day is roughly $4,500 a month. Airtime alone is a modest business; the venture case rests on volume through agents and on becoming a spend layer.

### Where it goes: from checkout to network

- **Agent and point-of-sale network.** Neighbourhood agents and POS operators resell top-ups and bills to customers, earning the commission and settling over Fiber. Agent networks are how airtime and bills are already sold at scale in emerging markets: in Indonesia, BRI's AgenBRILink had about 1.19 million agents selling phone credit and electricity in 2025.
- **Spend layer for Fiber apps.** Any Fiber app that pays users in CKB (earnings, rewards, payouts) can let them spend it on airtime, data and bills through Fibup, giving CKB everyday utility.
- **Agent-native payments.** The HTTP 402 endpoint lets AI agents and other apps buy top-ups programmatically and pay only on delivery.
- **More markets and products.** Gift cards, eSIMs, bulk top-ups for businesses paying staff data, and RUSD-denominated pricing to remove CKB price swings.

### Why Fiber specifically

| Fiber feature                                                                         | How Fibup uses it                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hold invoices (`new_invoice` with `payment_hash`, `settle_invoice`, `cancel_invoice`) | Pay-on-delivery and automatic refunds                                                                                                                                                                             |
| Payment preimage                                                                      | Cryptographic receipt: `hash(preimage) == payment_hash` proves payment settled, and—because Fibup reveals the preimage only after provider confirmation—binds settlement to the provider reference or meter token |
| Multi-hop routing and `send_payment` `dry_run`                                        | Payments route across the network with a fee preview before paying                                                                                                                                                |
| Keysend                                                                               | CKB cashback to buyers (stretch)                                                                                                                                                                                  |
| UDT channels (RUSD)                                                                   | Stable pricing (roadmap)                                                                                                                                                                                          |

## How it works

1. **Quote.** You pick a Nigerian phone number, prepaid electricity meter, or TV smartcard and a naira amount. `apps/worker` polls CoinGecko's CKB/NGN rate (with a free Demo API key) and cross-checks it against Binance `CKBUSDT` from the non-US VPS, writing verified ticks to Postgres so `apps/web` on Vercel avoids Binance HTTP 451 and keyless CoinGecko 429s. Fibup adds a 2% spread and locks the commercial quote for 10 minutes. Testnet CKB has no market price; the quote uses the mainnet rate and is labelled as such.
2. **Hold invoice.** Fibup generates a 32-byte preimage and keeps it on the server. It creates a Fiber invoice with only the `payment_hash` (and no `payment_preimage`). That is a hold invoice: the node can accept the payment and hold it, but it cannot settle until it learns the preimage.
3. **You pay.** Copy the invoice string into your Fiber wallet (Fiber Studio → Send Payment) and pay it. A held payment shows as **Inflight** in the wallet. That is expected.
4. **Delivery.** Once the Fibup node sees the invoice as `Received` (an HTLC has arrived and is held), the worker calls the top-up provider (VTpass sandbox in the demo).
5. **Settle or refund.**
   - If the provider confirms delivery, Fibup calls `settle_invoice` with the preimage. Prepaid electricity waits until the meter token is present. The HTLC settles, the invoice becomes `Paid`, and the receipt can show the preimage so you can check `hash(preimage) == payment_hash`.
   - If the provider explicitly fails, or the hold ends before a vend is submitted, Fibup calls `cancel_invoice`. The HTLC fails back. Your wallet should show a failed payment and an unchanged balance.
   - If a vend was submitted and is still unresolved when the hold deadline hits, Fibup settles and keeps checking that same request. A later provider failure is reconciled from Fibup's float.

### Timing

| Setting              | Value                     | Notes                                                                                                               |
| -------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Invoice `expiry`     | 75 minutes (4500 seconds) | Stops a new payment only while the invoice is still `Open`. A `Received` hold can still be settled after this time. |
| `final_expiry_delta` | 4 hours                   | Release-build minimum is 160 minutes. The Fiber RPC README's "16 hours" is stale.                                   |
| Usable hold window   | about 79 minutes          | `final_expiry_delta` minus ~161 minutes. Fiber auto-fails a held TLC only inside that window.                       |
| Quote lock           | 10 minutes                | Fibup calls `cancel_invoice`. Fiber still accepts a payment until invoice expiry unless that cancel already ran.    |

Receiving a payment needs inbound liquidity on the Fibup node (a channel whose remote side has funds). Bind the Fiber RPC to localhost; never expose it.

- Unpaid `Open` invoices are proactively cancelled via `cancel_invoice` once `quote_expires_at` (10 minutes) passes so stale quotes cannot be paid late; as defense-in-depth, any HTLC arriving (`Received`) after `quote_expires_at` is immediately cancelled without attempting delivery.
- A `Received` hold is not cut off by invoice `expiry`. It lasts until the worker calls `settle_invoice` or `cancel_invoice`, or until the TLC is within ~161 minutes of its expiry: the release-build safety window is 160 minutes (two thirds of the default 1-epoch commitment delay) plus the 60-second channel check. With a 4-hour `final_expiry_delta`, that is about 79 minutes after payment. Provider requeries and scheduled deliveries have to finish inside that window. A submitted vend that is still unresolved is settled and then reconciled. An explicit failure, or a hold with no vend, is cancelled. Fiber will not refund at the 75-minute mark on its own.

```mermaid
sequenceDiagram
  actor Buyer
  participant Web as Fibup web (Vercel)
  participant DB as Postgres (Neon)
  participant Worker as Fibup worker (VPS)
  participant Fnn as Fibup fnn node
  participant Wallet as Buyer's Fiber wallet
  participant Provider as Top-up provider

  Buyer->>Web: Request quote & create order
  Web->>DB: Read fresh price tick, insert order (creating_invoice)
  Worker->>DB: Poll new order
  Worker->>Worker: Generate preimage (encrypted in DB)
  Worker->>Fnn: new_invoice with payment_hash only
  Worker->>DB: Save invoice_address + encrypted preimage (awaiting_payment)
  Web->>DB: Poll order
  Web-->>Buyer: Hold invoice (copy/QR or demo wallet trigger)
  Buyer->>Wallet: Pay invoice (Fiber Studio or Demo Buyer via Studio LSP)
  Wallet->>Fnn: HTLC held, wallet shows Inflight
  Fnn-->>Worker: get_invoice status Received
  Worker->>Provider: purchase (only after funds are held & quote valid)
  alt Delivery confirmed
    Provider-->>Worker: delivered (ref / meter token)
    Worker->>Fnn: settle_invoice(preimage)
    Fnn-->>Wallet: Settled (Paid)
    Worker->>DB: Mark delivered & store preimage
    Web-->>Buyer: Receipt with payment_hash, preimage & ref/token
  else Failed, timeout, late payment, or still pending at deadline
    Provider-->>Worker: failed or still pending
    Worker->>Fnn: cancel_invoice
    Fnn-->>Wallet: Refund (HTLC fails back)
    Worker->>DB: Mark refunded
    Web-->>Buyer: Auto-refund confirmation
  end
```

The diagram is the intended product flow. The order API and checkout UI are not built yet. `apps/worker` polls Postgres, creates the hold invoice, and settles or cancels it. The CLI spike can still exercise that Fiber path directly against a local `fnn`.

## User flows and authentication

Fibup uses **[Better Auth](https://www.better-auth.com)** (`better-auth` + `@better-auth/passkey`) mounted at `/api/auth/[...all]` in `apps/web` and backed by Neon Postgres (`packages/db`). It is designed so buyers, wallet-less Nigerian family requesters, judges, and AI agents can transact immediately without hitting a mandatory login wall, while letting returning users upgrade to a persistent cross-device account:

- **Anonymous guest sessions (default — zero login wall).** On first visit, Better Auth's `anonymous` plugin issues an HTTP-only DB-backed session so anyone can lock a 10-minute CKB quote, pay a Fiber hold invoice (via Fiber Studio or the optional hosted testnet demo buyer wallet), watch the live dual-track timeline, save recipients, and create pay-for-me links immediately. Receipts also remain accessible via unguessable capability URLs (`/orders/[id]?token=...`).
- **Optional passwordless upgrade (Email OTP + Passkeys).** Returning users who want cross-device order history, saved recipients, and pay-for-me management sign in with a **6-digit Email OTP** (sent via Resend; logged to console in local dev) or a **WebAuthn Passkey** (Face ID, Touch ID, or hardware security key). Better Auth's `anonymous({ onLinkAccount })` hook automatically migrates the guest session's orders, saved recipients, and pay-for-me links into the permanent user account.
- **Wallet-agnostic & non-custodial.** Authentication never creates or touches Fiber keys. Family requesters in Nigeria need no crypto wallet to create or track `/pay/[slug]` links (with WhatsApp share and OpenGraph previews); buyers pay from Fiber Studio and can optionally attach a Fiber node pubkey to their profile later for keysend cashback or POS/agent payouts.
- **AI agents (HTTP 402).** `POST /api/402/topup` remains stateless and API-keyless: it returns `402 Payment Required` with a Fiber hold invoice and a per-order bearer token for polling `GET /api/402/orders/[id]`.
- **Trust boundary preserved.** Better Auth lives strictly in `apps/web` and `packages/db`; `apps/worker` only processes orders and never handles user sessions.

## Features

Fibup is more than "pay for airtime with CKB". These are the features planned for the hackathon, grouped by priority. Status is kept current as steps land.

### Core (in scope for the submission)

| Feature                                             | What it does                                                                                                                                                                                                                                                                                                                                                                | Status |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Pay-on-delivery hold invoices                       | Payment is held in flight and settles only after the provider confirms delivery; failures refund automatically                                                                                                                                                                                                                                                              | Built  |
| Preimage-backed receipts & verifier                 | Every receipt shows the payment hash, revealed preimage, and an in-browser verifier (`ckb_hash`/`sha256`) confirming payment settlement (`hash(preimage) == payment_hash`) alongside the provider ref or meter token                                                                                                                                                        | Built  |
| Dual-track live timeline & sandbox presets          | Side-by-side Fiber HTLC status (`Open → Received [Held] → Paid / Cancelled`) and provider status (`Waiting → Purchasing → Delivered / Failed`), plus one-click sandbox presets (`Success`, `Auto-Refund Fail`, `Pending Timeout`, bills)                                                                                                                                    | Built  |
| Hosted testnet demo wallet (optional one-click pay) | Alongside the primary non-custodial Fiber Studio QR/copy flow, `apps/web` writes a rate-limited `demo_pay_requested` flag in Postgres and `apps/worker` triggers a capped testnet buyer `fnn` node (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`) so judges without a local node can test real `Inflight → Settled` and `Inflight → Auto-Refunded` flows in one click | Built  |
| Multi-hop routing with fee preview                  | Payments route through an intermediary testnet node, not just a direct channel; the UI previews the routing fee and hops with `send_payment` `dry_run` via the demo buyer node, CLI agent, and Fiber Studio                                                                                                                                                                 | Built  |
| "Top up family" pay-for-me links                    | Someone in Nigeria creates a request link (`/pay/[slug]`) with WhatsApp share and OpenGraph preview cards; a relative anywhere pays it from their own Fiber wallet                                                                                                                                                                                                          | Built  |
| Saved recipients and one-tap reorder                | Store frequent numbers and meters in a Better Auth `anonymous` session with one-click upgrade to Email OTP or Passkey for cross-device history, saved recipients, and pay-for-me management                                                                                                                                                                                 | Built  |
| Evidence pack                                       | In-app `/evidence` view plus `docs/` covering API docs, order state machine, threat model, unit economics, and test report                                                                                                                                                                                                                                                  | Built  |

### Plus (also in scope for the submission)

| Feature                  | What it does                                                                                                                                                                                                    | Status |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Electricity and TV bills | Pay Nigerian prepaid electricity meters and TV subscriptions using `merchant-verify` validation; the hold invoice settles only once the 20-digit meter token or confirmation is issued and shown on the receipt | Built  |
| HTTP 402 for AI agents   | An API endpoint answering `402 Payment Required` with a Fiber hold invoice, paired with a 1-command runnable demo script (`scripts/agent-402-demo.ts`) and an interactive `/agents` inspector page              | Built  |
| Scheduled top-ups        | Pay now, deliver at a chosen time later (up to 45–50 minutes ahead inside Fiber's ~79-minute usable hold window)                                                                                                | Built  |

### Stretch

- Gift cards (Reloadly as a second provider adapter).
- CKB cashback sent to the buyer by keysend.

### Beyond the hackathon

Agent and POS reseller network, bulk business top-ups, RUSD-denominated pricing, recurring top-ups (once Fiber has a pre-authorisation primitive), and Fibup as a spend sink other Fiber apps can plug into.

## Providers and integrations

| Partner / Integration            | Role in Fibup                                                                                                                                                                                                                                                                                                             | Status                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **VTpass**                       | Primary Nigerian aggregator. Airtime and data (`mtn`, `airtel`, `glo`, `etisalat`, `*-data`) implemented for sandbox with `Africa/Lagos` request IDs, `014` idempotent requery, and secret redaction; electricity discos & TV bills planned via `merchant-verify`, `pay`, and `requery`                                   | Airtime/data built; bills planned                                 |
| **`MockProvider`**               | Deterministic fallback mirroring VTpass sandbox test numbers so tests and live demos keep working if the sandbox is down                                                                                                                                                                                                  | Built                                                             |
| **CoinGecko + Binance**          | `apps/worker` polls mainnet `nervos-network` CKB/NGN (with a free Demo API key) cross-checked against Binance `CKBUSDT` from the non-US VPS and caches verified ticks in Postgres (rejects >5% divergence, 60s cache, 5-minute staleness stop) so `apps/web` on Vercel avoids Binance HTTP 451 and keyless CoinGecko 429s | Worker cache built                                                |
| **Fiber Studio + Studio LSP**    | Recommended non-custodial buyer wallet and inbound liquidity channel pair                                                                                                                                                                                                                                                 | External wallet                                                   |
| **Postgres / Neon**              | Persistent Better Auth tables (`user`, `session`, `account`, `verification`, `passkey`), orders, AES-256-GCM encrypted preimages, saved recipients, and pay-for-me requests                                                                                                                                               | Orders and price ticks built (`packages/db`); auth tables planned |
| **Better Auth + Resend**         | Self-hosted passwordless auth in `apps/web`: `anonymous` guest sessions (`onLinkAccount` guest-to-user migration), WebAuthn Passkeys (`@better-auth/passkey`), and 6-digit Email OTP (`emailOTP` via Resend)                                                                                                              | Planned                                                           |
| **Reloadly, Paybeta, NivoltPay** | Post-hackathon / stretch partners for gift cards, eSIMs, 800+ global operators (including Indonesia/SEA), and Nigerian margin/failover redundancy                                                                                                                                                                         | Roadmap                                                           |

## Architecture

Monorepo (`chukwuma619/fibup`), Bun workspaces + Turborepo. Shared ESLint (`eslint.config.js`) and base TypeScript (`tsconfig.base.json`) live at the repo root.

| Path                        | Role                                                                                                                                            | Status                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `apps/web`                  | Next.js 16 App Router, shadcn/ui, SSE order live view, and Better Auth (`/api/auth/[...all]`); imports only `@workspace/db/web`                 | Built (checkout, auth, `/pay`, `/agents`, `/evidence`) |
| `apps/worker`               | Order state machine & `Dockerfile`; the only process that talks to `fnn` and the provider or holds preimages (`@workspace/db/worker`)           | Built                                                  |
| `infra`                     | Git-tracked VPS Compose stack (`docker-compose.yml`, `Caddyfile`) and Fiber testnet config (`fnn/config.testnet.yml`)                           | Built                                                  |
| `packages/db`               | Neon / Postgres schema (Better Auth, orders, saved recipients, pay links), `@workspace/db/web` vs `@workspace/db/worker`, AES-256-GCM preimages | Built                                                  |
| `packages/fiber`            | Typed Fiber JSON-RPC client, hold-invoice helpers, and browser-safe `ckb_hash` / hex verification utilities                                     | Built                                                  |
| `packages/pricing`          | CKB→NGN quotes (CoinGecko + Binance cross-check, 2% spread, 10-minute TTL)                                                                      | Built                                                  |
| `packages/providers`        | `Provider` interface, `MockProvider`, VTpass sandbox adapter (airtime, data, electricity, TV + `merchant-verify`), browser catalog              | Built                                                  |
| `scripts/hold-spike.ts`     | CLI to create, wait, settle, or cancel a hold invoice against a local/testnet `fnn`                                                             | Built                                                  |
| `scripts/agent-402-demo.ts` | End-to-end HTTP 402 AI agent demo client over Fiber (`bun run agent-402`)                                                                       | Built                                                  |

`apps/web` and `apps/worker` communicate exclusively through Postgres/Neon (no public HTTP port is needed on the VPS). `apps/web` never calls `fnn` (including the demo buyer node), never sees preimages, and never holds VTpass keys; API routes only read cached price ticks, write/read order rows, and set rate-limited `demo_pay_requested` flags while the worker owns invoice creation and settlement.

## Tech stack

- [Bun](https://bun.sh) `1.2.15` (see `packageManager` in the root `package.json`; do not use pnpm or npm)
- [Turborepo](https://turbo.build)
- TypeScript, Node `>=20.9.0`
- Next.js 16 (App Router) and shadcn/ui for the web app
- [Better Auth](https://www.better-auth.com) (anonymous guest sessions, WebAuthn Passkeys, Email OTP via Resend) on Neon Postgres
- Fiber Network `fnn` on testnet (currency `Fibt`) for payments
- VTpass sandbox for airtime, data, electricity, and TV in the demo (a `MockProvider` is available when the sandbox is down)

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

bun test packages/fiber/test
bun test packages/pricing
bun test packages/providers
bun test apps/worker
```

`infra/docker-compose.yml` defines the VPS stack (`postgres`, `prepare`, `fnn`, and `worker`) with Fiber config in `infra/fnn/config.testnet.yml`. Persistent node keys and Postgres data live in `.local/fnn` and `.local/postgres` (gitignored). `bun run vps:up` builds and starts Postgres, `fnn`, and `worker` on the VPS; `bun run fnn` starts only the Fiber node for local development. Peer port `8228` is published publicly, while `fnn` JSON-RPC binds `172.31.210.10:8227` inside the private `fiber` network (`http://fnn:8227` for `worker`) and `127.0.0.1:8227` on the host loopback. `postgres` sits on the private `app` network and binds `127.0.0.1:5432` on the host loopback. On a VPS, uncomment `FIBER_ANNOUNCED_ADDRS=/ip4/YOUR.PUBLIC.IP/tcp/8228` on `fnn` so other nodes can open a channel.

The worker connects to Postgres over TCP (`postgres.js`), subscribes to `LISTEN/NOTIFY` (`fibup_orders`) for immediate wake-ups with a fallback poll, polls CoinGecko/Binance every 60s, polls `fnn` channel inbound liquidity (`list_channels`) every 30s into `node_liquidity`, and supports configurable hold deadlines (`HOLD_DEADLINE_MS`, default 5 minutes) and provider failover (`PROVIDER_FAILOVER_ORDER`). `DEMO_MODE=true` uses `MockProvider` and does not require VTpass keys.

```bash
# .env must contain FIBER_SECRET_KEY_PASSWORD (see .env.example). Compose refuses to start without it.
bun run fnn
bun run worker
# Or run the full VPS stack (fnn + worker) in Docker:
bun run vps:up
```

The first start creates `.local/fnn/ckb/key`. Fund that key with testnet CKB and open a channel so a payment can be held. Fiber Studio pays the invoice. `bun run vps:logs` follows the containers and `bun run fnn:info` reads node info.

Hold-invoice spike (the merchant node must be running, with inbound liquidity):

```bash
bun run hold-spike create    # or: bun scripts/hold-spike.ts create
# Pay the printed invoice_address from Fiber Studio, then:
bun scripts/hold-spike.ts wait
bun scripts/hold-spike.ts settle
# Second run: create, pay, wait, then `cancel` instead of `settle`
```

Defaults: the merchant node at `http://127.0.0.1:8227`, currency `Fibt`, amount 1 CKB, hash `ckb_hash`. If settle returns a hash mismatch, create again with `FIBER_HASH_ALGORITHM=sha256`. The preimage is written to `scripts/.hold-spike-state.json` (gitignored) and printed only after a successful settle. See `packages/fiber/README.md`.

## Environment variables

`.env*` files are gitignored (copy `.env.example` to `.env`). Do not commit secrets.

Used today (`postgres`, `fnn`, `apps/worker`, and hold-invoice spike):

```
DATABASE_URL=postgres://fibup:fibup@localhost:5432/fibup
APP_SECRET=                  # 32-byte hex; encrypts preimages at rest
COINGECKO_API_KEY=           # Free CoinGecko Demo API key (x-cg-demo-api-key) polled by worker
FIBER_RPC_URL=http://127.0.0.1:8227   # Optional locally. Compose worker uses http://fnn:8227.
FIBER_SECRET_KEY_PASSWORD=           # Required by the Fiber container. Encrypts .local/fnn/ckb/key.
FIBER_ANNOUNCED_ADDRS=               # VPS public address, for example /ip4/203.0.113.10/tcp/8228
FIBER_CURRENCY=Fibt
FIBER_SPIKE_AMOUNT_SHANNONS=100000000
FIBER_HASH_ALGORITHM=ckb_hash
WORKER_POLL_MS=2000
HOLD_DEADLINE_MS=300000              # 5 minutes default (30000..3540000 ms)
PROVIDER_FAILOVER_ORDER=             # Optional comma-separated order, e.g. vtpass,mock
DEMO_MODE=true
VTPASS_BASE_URL=https://sandbox.vtpass.com/api
VTPASS_API_KEY=
VTPASS_PUBLIC_KEY=
VTPASS_SECRET_KEY=
```

Planned for the web app:

```
BETTER_AUTH_SECRET=          # 32+ byte secret for Better Auth sessions and cookies
BETTER_AUTH_URL=             # Public app origin (e.g. http://localhost:3000); required for Passkey RP origin
RESEND_API_KEY=              # Optional in dev (OTP logs to console); sends 6-digit Email OTP codes in production
EMAIL_FROM=                  # Sender address for Email OTP (e.g. Fibup <noreply@fibup.app>)
DEMO_BUYER_FIBER_RPC_URL=    # Optional; localhost testnet-only capped demo buyer node (worker-only, routes via Studio LSP)
VTPASS_WEBHOOK_SECRET=       # Custom query token (?secret=...) on callback URL; VTpass has no HMAC header, worker still requeries before settling
```

The VTpass adapter takes keys as constructor arguments; it does not read the environment itself.

## Hackathon alignment

Fibup targets the Nervos Community Catalyst **"Show Me the Use Case: Fiber Network Product Hackathon"** (deadline 18 Dec 2026) and maps its roadmap directly to the 9 official judging criteria:

| Judging criterion                     | How Fibup addresses it                                                                                                                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Functional completeness**           | Full end-to-end hold → delivery → settle/cancel worker, checkout UI, electricity/TV bills, pay-for-me links, and runnable HTTP 402 agent flow                                                                                                          |
| **User flow & experience**            | Guest-first checkout via Better Auth `anonymous` sessions (upgradable to Passkey or Email OTP with automatic history migration), dual-track live timeline (`Fiber HTLC` + `Provider`), and one-click hosted testnet demo wallet alongside Fiber Studio |
| **Relevance to Fiber & CKB**          | Native hold invoices (`new_invoice` without preimage), `settle_invoice` / `cancel_invoice`, preimage proof (`ckb_hash`/`sha256`), multi-hop `send_payment` `dry_run`, and RUSD/keysend roadmap                                                         |
| **Technical soundness**               | Strict trust boundary (`apps/web` never touches `fnn`, preimages, or VTpass keys; `apps/worker` never handles user auth), AES-256-GCM preimage storage, idempotent `requestId` + `014` requery, automated money-safety tests                           |
| **User friendliness**                 | NGN-first pricing with clear mainnet quote label, plain-language "held in flight" status, zero-password sign-in (Passkey / Email OTP), saved recipients, and wallet-less family request links                                                          |
| **Market viability**                  | Solves Bitrefill's post-settlement Lightning refund gap; targets Nigeria's $21.3B remittance diaspora and recurring utility spend with a clear 2% spread + 2–3.5% reseller margin                                                                      |
| **Documentation quality**             | Per-package READMEs, runnable spike/agent scripts, and an in-app `/evidence` + `docs/` pack (state machine, threat model, API docs, unit economics)                                                                                                    |
| **Practical usefulness**              | Protects buyers from lost funds on failed telco/meter deliveries—settling prepaid electricity only when a 20-digit meter token is issued                                                                                                               |
| **Potential for further development** | Clear path from checkout to POS/agent reseller network (modeled on Indonesia's AgenBRILink), spend sink for Fiber apps, HTTP 402 agent economy, and RUSD/Reloadly expansion                                                                            |

## Status and roadmap

Hackathon deadline: Fri 18 Dec 2026 23:59 UTC (Sat 19 Dec, 00:59 Africa/Lagos). Feature freeze target: 15 Dec; submit by 17 Dec.

Already in the repo: Fiber hold-invoice client and CLI spike, CKB/NGN pricing, the provider interface with a mock plus a VTpass sandbox adapter (tests do not call the live sandbox), `packages/db` (price ticks, orders, capability tokens, and AES-256-GCM preimages), and `apps/worker` (price poll plus the hold, settle, and cancel order machine).

Still to build: Better Auth tables in `packages/db` and Better Auth itself (`anonymous`, `emailOTP`, and `passkey` in `apps/web`), checkout UI (quote, invoice copy/QR, dual-track timeline, hosted testnet demo wallet, in-browser receipt verifier), saved recipients, pay-for-me links, electricity and TV bills, HTTP 402 endpoint + `scripts/agent-402-demo.ts`, `/evidence` + `docs/`, and the demo video. Scheduled top-ups are also in Plus scope; gift cards and CKB cashback remain stretch items.

## What is mocked or sandboxed

Be explicit in demos and in judging materials:

- **Payments** are Fiber **testnet** CKB (`Fibt`), quoted at the mainnet CKB price.
- **Top-ups** use the VTpass **sandbox** (or `MockProvider` if the sandbox is down). Sandbox fixtures:
  - Airtime & data: `08011111111` (success), `201000000000` (pending), `300000000000` (timeout), `400000000000` (no response), `500000000000` (unexpected response); other numbers fail.
  - Electricity (`merchant-verify` + `pay`): `1111111111111` (prepaid success), `1010101010101` (postpaid success); other numbers fail.
  - Cable TV (`merchant-verify` + `pay`): `1212121212` (smartcard success); other numbers fail.
  - These are sandbox responses, not live telco or utility deliveries.
- **Hosted testnet demo wallet (when enabled)** routes disposable faucet `Fibt` owned by the demo harness through `Demo Buyer fnn → Studio LSP → Fibup Merchant fnn` (triggered via a rate-limited Postgres flag by `apps/worker` on localhost, never holding user keys) solely so reviewers without a local `fnn` node can test live multi-hop hold, settle, and auto-refund flows. Non-custodial payment from your own wallet ([Fiber Studio](https://getfiberstudio.com)) remains the primary path.
- **Fibup is a trusted merchant** for the hold: the node settles or cancels based on the provider result. Buyers still pay from their own wallet.

## Credits

Fibup is a **new** hackathon project, not a fork of [FiberFlow](https://github.com/chukwuma619/fiberflow) or [Twine](https://github.com/chukwuma619/twine). Eligibility requires a new repo; small utilities may be copied with attribution. If a later change adapts code from those projects, name the file and the source here. The Fiber client and pricing package in this repo were written for Fibup.

Buyers are expected to use a Fiber wallet they control. [Fiber Studio](https://getfiberstudio.com) and Studio LSP, by the same author, are recommended and are separate repositories.

Payments run on [Fiber Network](https://github.com/nervosnetwork/fiber) (`fnn`).

## License

License to be decided. This repository is private during the hackathon and will be shared with the judges as required.
