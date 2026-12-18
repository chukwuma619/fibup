# Fibup

Pay-on-delivery airtime, data bundles, eSIMs, gift cards, electricity, and cable TV top-ups, paid in CKB over [Fiber Network](https://github.com/nervosnetwork/fiber).

You pay from any non-custodial Fiber wallet; **Studio LSP** provides inbound liquidity so Fibup can receive payments. Fibup never holds buyer keys.

## Live deployment

Fibup is deployed live at **[https://fibup.backr.site](https://fibup.backr.site)** (real Fiber **testnet** `Fibt` hold invoices over TLS with deterministic `MockProvider` fulfillment):

- **Storefront:** [https://fibup.backr.site](https://fibup.backr.site)
- **HTTP 402 Agent Inspector:** [https://fibup.backr.site/agents](https://fibup.backr.site/agents)
- **Family Pay-for-Me Links:** [https://fibup.backr.site/pay](https://fibup.backr.site/pay)
- **Health & Market APIs:** [`/api/health`](https://fibup.backr.site/api/health), [`/api/market`](https://fibup.backr.site/api/market)

> **Testing on Fiber testnet:** **[Fiber Studio](https://getfiberstudio.com)** is the recommended wallet for testing (or run your own `fnn` node) — fund from the Pudge faucet, open a channel to **Studio LSP** or a public Fiber testnet node, and follow [`docs/testing-guide.md`](./docs/testing-guide.md).

## How it works

Most crypto top-up checkouts settle immediately and then issue store credit or manual refunds if a biller fails. Fibup uses Fiber **hold invoices** so payment finality follows delivery finality:

1. **Quote.** Pick a country, product, recipient, and amount across the storefront (`NG`/`NGN`, `GH`/`GHS`, `KE`/`KES`, `GB`/`GBP`, `FR`/`EUR`, plus global `USD` eSIMs and gift cards). `apps/worker` polls CoinGecko `nervos-network` (`usd,ngn,ghs,kes,gbp,eur`, free public API or optional Demo API key) cross-checked against Binance `CKBUSDT` (`<=5%` divergence gate, 60s refresh, 7-day tick cache) and writes verified 6-currency ticks to Postgres (`price_ticks.rates` JSONB). `apps/web` applies a 2% spread on the quoted amount and locks the commercial quote directly in minor units of the selected face currency (`lockMinorQuote`) for 10 minutes. Testnet CKB (`Fibt`) has no market price; quotes use the mainnet spot rate and are labelled as such.
2. **Hold invoice.** `apps/worker` generates a random 32-byte preimage, encrypts it at rest with AES-256-GCM (`order.id` AAD), and creates a Fiber invoice with only the `payment_hash` (no `payment_preimage`). The node accepts and holds the incoming HTLC (`Received`) without being able to settle until the worker supplies the preimage.
3. **Pay.** Copy or scan the invoice from your Fiber wallet (or trigger the optional hosted testnet demo buyer node). While held, the payment appears **Inflight** in the wallet.
4. **Delivery.** Once `get_invoice` reports `Received` (and `deliver_at` is reached for scheduled top-ups), `apps/worker` checks that `quote_expires_at` has not passed, stamps a single `Africa/Lagos` `request_id`, and calls `MockProvider.purchase`.
5. **Settle, refund, or reconcile.**
   - **Delivery confirmed:** `apps/worker` calls `settle_invoice(preimage)` (prepaid electricity requires a 20-digit meter token before settling). The HTLC settles (`Paid`), the encrypted preimage ciphertext is wiped, and the revealed preimage is shown on the receipt so anyone can verify `hash(preimage) == payment_hash`.
   - **Failure, late payment, or deadline before vend:** `apps/worker` calls `cancel_invoice`. The HTLC fails back to the sender's wallet automatically (`Refunded`).
   - **Submitted vend still unresolved at hold deadline:** `apps/worker` settles (`reconciling`) and keeps requerying the same `request_id`. Any subsequent provider failure is reconciled from Fibup's float.

```mermaid
sequenceDiagram
  actor Buyer
  participant Web as Fibup web
  participant DB as Postgres
  participant Worker as Fibup worker
  participant Fnn as Fibup fnn node
  participant Wallet as Buyer's Fiber wallet
  participant Provider as MockProvider

  Buyer->>Web: Request quote & create order
  Web->>DB: Read fresh price tick, insert order (creating_invoice)
  Worker->>DB: Poll / LISTEN new order
  Worker->>Worker: Generate preimage (AES-256-GCM encrypted in DB)
  Worker->>Fnn: new_invoice with payment_hash only
  Worker->>DB: Save invoice_address + encrypted preimage (awaiting_payment)
  Web->>DB: Poll / SSE order updates
  Web-->>Buyer: Hold invoice (copy/QR or demo wallet trigger)
  Buyer->>Wallet: Pay invoice (any Fiber wallet or Demo Buyer via Studio LSP)
  Wallet->>Fnn: HTLC held, wallet shows Inflight
  Fnn-->>Worker: get_invoice status Received
  Worker->>Provider: purchase (only after funds are held & quote valid)
  alt Delivery confirmed
    Provider-->>Worker: delivered (ref / token)
    Worker->>Fnn: settle_invoice(preimage)
    Fnn-->>Wallet: Settled (Paid)
    Worker->>DB: Mark delivered & store revealed preimage
    Web-->>Buyer: Receipt with payment_hash, preimage & ref/token
  else Explicit failure, late payment, or deadline before vend
    Provider-->>Worker: failed (or quote expired)
    Worker->>Fnn: cancel_invoice
    Fnn-->>Wallet: Refund (HTLC fails back)
    Worker->>DB: Mark refunded
    Web-->>Buyer: Auto-refund confirmation
  else Submitted vend still pending at hold deadline
    Provider-->>Worker: pending at hold_deadline_at
    Worker->>Fnn: settle_invoice(preimage)
    Fnn-->>Wallet: Settled (Paid)
    Worker->>DB: Mark reconciling & keep requerying request_id
    Web-->>Buyer: Reconciling status & eventual delivery/make-good
  end
```

### Timing & Hold Windows

| Setting                  | Value                          | Notes                                                                                                     |
| ------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Invoice `expiry`         | 75 minutes (`4500` s)          | Stops new payments while `Open`. Does not cut off a `Received` hold.                                      |
| `final_expiry_delta`     | 4 hours                        | Release-build minimum is `160` minutes.                                                                   |
| Usable hold window       | ~79 minutes                    | `final_expiry_delta` minus ~161-minute release TLC safety cutoff (`160m` + `60s` channel check).          |
| Max safe hold / schedule | `59` min / `50` min            | `MAX_SAFE_HOLD_MS` leaves a 20-minute buffer; `MAX_SCHEDULE_LEAD_MS` caps scheduled delivery at `50` min. |
| Default hold deadline    | 5 minutes (`HOLD_DEADLINE_MS`) | Configurable from `30000` ms to `3540000` ms.                                                             |
| Quote lock               | 10 minutes (`QUOTE_TTL_MS`)    | Unpaid `Open` invoices are cancelled at expiry; late incoming `Received` HTLCs are cancelled immediately. |

Receiving payments requires inbound liquidity on the Fibup node (channels with remote balance). Keep the Fiber JSON-RPC port bound to loopback or a private Docker network; never expose it publicly.

## Features

- **Pay-on-delivery hold invoices:** `new_invoice` with `payment_hash` only (`ckb_hash` or `sha256`), `settle_invoice` on confirmed delivery, `cancel_invoice` on failure or late payment.
- **Cryptographic receipt verifier:** Receipts display the `payment_hash`, revealed preimage, and an in-browser verifier (`ckb_hash` / `sha256`) with a 1-byte tamper test.
- **Dual-track live timeline & sandbox presets:** Side-by-side Fiber HTLC and fulfillment status over SSE (`/api/orders/[id]/stream`), plus one-click sandbox test chips.
- **Multi-country storefront:** 5 countries (`ng`, `gh`, `ke`, `gb`, `fr`), 5 languages (`en`, `zh`, `fr`, `sw`, `ha`), and 6 currencies (`NGN`, `GHS`, `KES`, `GBP`, `EUR`, `USD`) covering airtime, data bundles, eSIMs, gift cards, prepaid/postpaid electricity, and cable TV.
- **Recipient verification & scheduled delivery:** Pre-checkout meter/smartcard lookup via `POST /api/verify-recipient` (`MockProvider.verifyRecipient`) and scheduled holds (`+2m`, `+15m`, `+30m`).
- **Pay-for-me links (`/pay`, `/pay/[slug]`):** Shareable family request links with WhatsApp sharing and dynamic OpenGraph preview images.
- **Saved recipients & one-tap reorder:** Stored in Postgres via `/api/recipients` and accessible on `/orders` and `/shop/[slug]`.
- **Hosted testnet demo wallet (optional):** When `DEMO_BUYER_ENABLED=true` on `apps/web` and `DEMO_BUYER_FIBER_RPC_URL` is configured on `apps/worker`, `apps/web` sets a rate-limited `demo_pay_requested` flag and `apps/worker` previews routing (`send_payment` `dry_run`) and sends capped faucet `Fibt` (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`).
- **HTTP 402 agent API (`/api/402/topup`, `/agents`):** API-keyless `402 Payment Required` endpoint with bearer-token polling (`GET /api/402/orders/[id]`), an interactive `/agents` inspector, and `bun run agent-402`.

## User flows and authentication

Fibup uses [Better Auth](https://www.better-auth.com) (`better-auth` + `@better-auth/passkey`) mounted at `/api/auth/[...all]` in `apps/web` and backed by Postgres (`packages/db`).

- **Anonymous guest sessions (default):** Visitors receive an HTTP-only DB-backed guest session via Better Auth's `anonymous` plugin so they can lock quotes, place orders, save recipients, and create `/pay/[slug]` links without signing up. Receipts are also accessible via capability URLs (`/orders/[id]?token=...`).
- **Email/password & passkeys:** Guests can register or sign in with email and password or a WebAuthn passkey. Better Auth's `anonymous({ onLinkAccount })` hook migrates existing guest orders, saved recipients, and pay-for-me requests to the account.
- **HTTP 402 agents:** `POST /api/402/topup` is stateless and issues a per-order `accessToken` for `GET /api/402/orders/[id]` and SSE streaming.
- **Trust boundary:** Better Auth runs only in `apps/web` and `packages/db`; `apps/worker` never handles user sessions.

## Architecture

Bun workspaces + Turborepo monorepo with shared ESLint (`eslint.config.js`) and base TypeScript (`tsconfig.base.json`).

| Path                        | Role                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                  | Next.js 16 App Router UI, SSE order stream, Better Auth (`/api/auth/[...all]`), HTTP 402 API, and `Dockerfile`; uses `@workspace/db/web` only                                   |
| `apps/worker`               | Order state machine & `Dockerfile`; only service that talks to `fnn`, runs `MockProvider`, polls prices/liquidity, or accesses encrypted preimages (`@workspace/db/worker`)     |
| `infra`                     | Docker Compose stack (`docker-compose.yml`, `Caddyfile`) and Fiber testnet config (`fnn/config.testnet.yml`)                                                                    |
| `packages/db`               | Postgres schema (Better Auth, orders, price ticks, node liquidity, saved recipients, pay requests), `@workspace/db/web` vs `@workspace/db/worker`, AES-256-GCM preimage helpers |
| `packages/fiber`            | Typed Fiber JSON-RPC client, hold-invoice helpers, and browser-safe `ckb_hash` / `sha256` / hex utilities                                                                       |
| `packages/pricing`          | Multi-currency CKB quote engine (6-currency CoinGecko + Binance cross-check, minor-unit math, 2% spread, 10-minute TTL)                                                         |
| `packages/providers`        | `MockProvider` deterministic fulfillment & verification, plus the shared product catalog                                                                                        |
| `scripts/hold-spike.ts`     | CLI to create, wait, settle, or cancel a hold invoice against a local/testnet `fnn` (`bun run hold-spike`)                                                                      |
| `scripts/agent-402-demo.ts` | End-to-end HTTP 402 AI agent demo client over Fiber (`bun run agent-402`)                                                                                                       |

`apps/web` and `apps/worker` communicate exclusively through Postgres (`LISTEN/NOTIFY` on `fibup_orders` plus fallback polling). `apps/web` has no network route to `fnn` and cannot access the worker-only `order_secrets` table.

## Tech stack

- [Bun](https://bun.sh) `1.2.15` (`packageManager` in root `package.json`) & [Turborepo](https://turbo.build)
- TypeScript, Node `>=20.9.0`
- Next.js `16.4.6` (App Router), React `19.3.1`, Tailwind CSS v4, shadcn/ui (`@base-ui/react`)
- [Better Auth](https://www.better-auth.com) (`anonymous`, email/password, `@better-auth/passkey`)
- PostgreSQL 16 + Drizzle ORM
- Fiber Network `fnn` `0.10.1` (testnet `Fibt`)

## Development

### Quickstart (Fresh Checkout)

Choose either the full Docker Compose stack or local hot-reload development (`apps/web` + `apps/worker` on host). Without `apps/worker` running, checkout quotes fail with `"No cached CKB price yet"` and new orders stay in `creating_invoice`.

#### Option A — Full Docker stack (recommended)

1. Create `.env` and populate the required secrets:

   ```bash
   cp .env.example .env
   # Populate FIBER_SECRET_KEY_PASSWORD, APP_SECRET (32-byte hex: openssl rand -hex 32),
   # and BETTER_AUTH_SECRET (32+ bytes: openssl rand -hex 32)
   ```

2. Build and start Postgres, Drizzle migrations (`migrate`), `fnn`, `worker`, and `web`:

   ```bash
   bun run vps:up
   ```

3. Verify the node and web health check (`http://localhost:3000`):

   ```bash
   bun run fnn:info
   curl -s http://localhost:3000/api/health
   ```

> **Note on local testnet payments:** Storefront quotes, order creation, and `MockProvider` branches work out of the box once `worker` writes a verified price tick. Paying a real testnet hold invoice against a fresh local `fnn` node requires funding that node's CKB testnet key and opening a channel with inbound liquidity (or testing against the hosted demo instance).

#### Option B — Local dev (`apps/web` + `apps/worker` on host)

1. Install dependencies and configure `.env`:

   ```bash
   bun install
   cp .env.example .env
   # Populate FIBER_SECRET_KEY_PASSWORD, APP_SECRET, and BETTER_AUTH_SECRET
   ```

2. Start Postgres and `fnn` first:

   ```bash
   docker compose --env-file .env -f infra/docker-compose.yml up -d postgres fnn
   ```

3. Apply Drizzle migrations and provision the `fibup_web` / `fibup_worker` roles:

   ```bash
   bun run db:migrate
   ```

4. Start the worker (terminal 1) and Next.js web app (terminal 2):

   ```bash
   bun run worker   # terminal 1: polls CoinGecko/Binance, liquidity, and mints/settles hold invoices
   bun run dev      # terminal 2: Next.js storefront on http://localhost:3000
   ```

### Verification commands

```bash
bun run build
bun run lint
bun run format
bun run format:check
bun run typecheck
bun run test

bun test packages/db/test
bun test packages/fiber/test
bun test packages/pricing
bun test packages/providers
bun test apps/worker
bun --filter web test
```

### Docker Compose & local nodes

`infra/docker-compose.yml` defines `postgres`, `migrate` (applies Drizzle migrations and provisions `fibup_web`/`fibup_worker` roles), `prepare` (generates `.local/fnn/ckb/key` on first run), `fnn` (`nervos/fiber:0.10.1`), `worker`, `web`, and an optional `caddy` reverse proxy (`--profile proxy`).

- `postgres` sits on the `app` network and binds `127.0.0.1:5432`.
- `fnn` exposes peer port `8228` publicly and binds JSON-RPC to `172.31.210.10:8227` on the private `fiber` network (`http://fnn:8227` for `worker`) and `127.0.0.1:8227` on localhost.
- `web` sits on the `app` network only and binds `127.0.0.1:3000`.
- On a public VPS, set `FIBER_ANNOUNCED_ADDRS=/ip4/YOUR.PUBLIC.IP/tcp/8228` on `fnn` so external nodes can open channels.

```bash
bun run fnn          # start only the Fiber node for local dev
bun run worker       # run the worker locally
bun run vps:up       # build and start postgres, fnn, worker, and web in Docker
bun run vps:logs     # follow container logs
bun run fnn:info     # query local fnn node info
```

Hold-invoice CLI spike (requires a running `fnn` node with inbound liquidity):

```bash
bun run hold-spike create    # prints invoice_address; pay it from any Fiber wallet
bun run hold-spike wait
bun run hold-spike settle    # or `cancel` on a second run to test auto-refund
```

The spike preimage is stored in `scripts/.hold-spike-state.json` (gitignored). See [`packages/fiber/README.md`](./packages/fiber/README.md).

Run the interactive HTTP 402 agent CLI demo against the live VPS deployment (or omit `FIBUP_WEB_URL` to target `http://localhost:3000`):

```bash
FIBUP_WEB_URL=https://fibup.backr.site bun run agent-402
```

## Environment variables

`.env*` files are gitignored (start from `.env.example`).

Database & migrations:

```bash
POSTGRES_USER=fibup
POSTGRES_PASSWORD=fibup
POSTGRES_DB=fibup
MIGRATE_DATABASE_URL=postgres://fibup:fibup@localhost:5432/fibup
WEB_DATABASE_PASSWORD=fibup_web
WORKER_DATABASE_PASSWORD=fibup_worker
DATABASE_URL=postgres://fibup_web:fibup_web@localhost:5432/fibup
WORKER_DATABASE_URL=postgres://fibup_worker:fibup_worker@localhost:5432/fibup
# POSTGRES_DATA_DIR=../.local/postgres
```

Fiber node & worker (`fnn`, `apps/worker`, and `hold-spike`):

```bash
FIBER_SECRET_KEY_PASSWORD=           # Required by fnn container; encrypts .local/fnn/ckb/key
FIBER_DATA_DIR=../.local/fnn         # Optional override relative to infra/
FIBER_ANNOUNCED_ADDRS=               # Optional VPS public address, e.g. /ip4/203.0.113.10/tcp/8228
# FIBER_SPIKE_AMOUNT_SHANNONS=100000000
APP_SECRET=                          # 32-byte hex; encrypts preimages with AES-256-GCM
# COINGECKO_API_KEY=                 # Optional CoinGecko Demo API key (omit for free public endpoint)
FIBER_RPC_URL=http://127.0.0.1:8227  # Compose worker defaults to http://fnn:8227
DEMO_BUYER_FIBER_RPC_URL=            # Optional capped testnet buyer fnn node (worker-only)
DEMO_BUYER_MAX_SHANNONS=5000000000
FIBER_CURRENCY=Fibt
FIBER_HASH_ALGORITHM=ckb_hash
WORKER_POLL_MS=2000
WORKER_CONCURRENCY=5
HOLD_DEADLINE_MS=300000              # 5 minutes default (30000..3540000 ms)
```

Web app & reverse proxy (`apps/web`, `Caddy`):

```bash
BETTER_AUTH_SECRET=                  # 32+ byte secret for Better Auth sessions and cookies
BETTER_AUTH_URL=http://localhost:3000
DEMO_BUYER_ENABLED=false
FIBUP_DOMAIN=:80                     # Domain for Caddy when running --profile proxy
```

## Sandbox and mock boundaries

- **Payments:** Invoices and HTLC holds run on real Fiber **testnet** (`Fibt`), quoted using mainnet CKB spot prices.
- **Live multi-currency FX & canonical multi-country networks:** CoinGecko + Binance live spot ticks store all 6 currencies (`USD`, `NGN`, `GHS`, `KES`, `GBP`, `EUR`) in `price_ticks.rates` JSONB, and all 5 countries (`ng`, `gh`, `ke`, `gb`, `fr`) have first-class canonical `Network` IDs in `@workspace/providers` (`text` in Postgres, validated in `@workspace/providers`) with country-aware recipient verification fixtures. Monetary amounts are stored as exact integer minor units (`amount_minor`, `fee_minor`, `amount_usd_cents`) under a `$150` USD single-order cap (`MAX_ORDER_AMOUNT_USD_CENTS = 15_000`), and preimage ciphertexts + invoice claim locks live in the worker-only `order_secrets` table. (`UNITS_PER_USD` is used only for offline catalog range labels before a live tick loads.)
- **Fulfillment (`MockProvider`):** `packages/providers/src/mock.ts` deterministically simulates telco, utility, eSIM, and gift-card fulfillment with no external biller connected:
  - Airtime & data: `08011111111` (delivered), `201000000000` (pending until deadline), `300000000000` (timeout error), `400000000000` (empty response error), `500000000000` (unexpected response error); any other valid phone number fails and auto-refunds.
  - Electricity: `1111111111111` (prepaid success with 20-digit meter token) and `1010101010101` (postpaid success); other numbers fail.
  - Cable TV: `1212121212` (smartcard success); other numbers fail.
  - eSIM & gift cards: any valid email returns a mock activation QR/code or voucher code.
- **Optional hosted demo buyer:** Routes disposable testnet faucet `Fibt` through `Demo Buyer fnn → Studio LSP → Fibup Merchant fnn` when enabled via `DEMO_BUYER_ENABLED=true` on `apps/web` and `DEMO_BUYER_FIBER_RPC_URL` on `apps/worker`.
- **Trust model:** Fibup acts as the merchant oracle deciding `settle_invoice` vs. `cancel_invoice` based on the fulfillment result while buyers pay from their own wallets.

## Documentation

| Document                                           | Focus                                                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [`docs/testing-guide.md`](./docs/testing-guide.md) | Step-by-step buyer and judge guide for paying on Fiber testnet (Fiber Studio recommended or `fnn`) |
| [`docs/architecture.md`](./docs/architecture.md)   | Web/worker/Postgres trust boundaries, routes, and SSE updates                                      |
| [`docs/state-machine.md`](./docs/state-machine.md) | Dual-track order state machine, worker pass order, hold windows, and `MockProvider` fixtures       |
| [`docs/threat-model.md`](./docs/threat-model.md)   | Money-safety invariants, AES-256-GCM preimages, quote expiry, and idempotent requery               |
| [`docs/api-402.md`](./docs/api-402.md)             | HTTP `402 Payment Required` agent API specification and `curl` quickstart                          |

## Acknowledgments

Built on [Fiber Network](https://github.com/nervosnetwork/fiber) (`fnn`), using Studio LSP as our inbound liquidity provider.
