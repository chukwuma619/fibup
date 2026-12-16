# Fibup Architecture

Fibup separates the user-facing web app (`apps/web`) from the payment and fulfillment engine (`apps/worker`) across isolated Docker networks and distinct Postgres logins.

## Trust Boundaries

- **`apps/web` (`app` network only):** Next.js 16 App Router UI, API routes, and Better Auth (`anonymous`, email and password, `passkey`). Imports only `@workspace/db/web`, `@workspace/db/events`, `@workspace/db/limits`, `@workspace/pricing`, `@workspace/providers`, `@workspace/providers/catalog`, `@workspace/providers/types`, `@workspace/fiber/hash`, and `@workspace/fiber/hex` (never `@workspace/db/worker` or the `FiberClient` RPC client). It has zero network route to `fnn` and connects to Postgres as `fibup_web`, which can create orders and read public order status without access to the worker-only `order_secrets` table (`REVOKE ALL` from `fibup_web`) or permission to mutate Fiber/provider state.
- **`apps/worker` (`app` + `fiber` networks):** Connects to Postgres as `fibup_worker` over TCP (`LISTEN/NOTIFY` on `fibup_orders` + fallback poll) and talks to `fnn` at `http://fnn:8227` (`172.31.210.10:8227`). Owns 32-byte preimage generation, AES-256-GCM encryption (`order.id` AAD) stored in the worker-only `order_secrets` table, Fiber `new_invoice` / `settle_invoice` / `cancel_invoice`, inbound channel liquidity monitoring (`list_channels`), CoinGecko + Binance `CKBUSDT` price cross-checking (`price_ticks.rates` JSONB), and idempotent fulfillment through `MockProvider`. Monetary amounts use integer minor units (`amount_minor`, `fee_minor`, `amount_usd_cents`) protected by SQL `CHECK` constraints, `orders.pay_request_id` FK, and unique saved recipient target upserts. Schema migrations remain on the owner login (`MIGRATE_DATABASE_URL`).

## Web Routes & APIs

Page routes live under `/[country]/[lang]/...`, with `apps/web/proxy.ts` redirecting unprefixed paths (such as `/shop/[slug]`, `/orders`, `/pay`, and `/agents`) to the resolved locale prefix.

- **Storefront & Checkout:** `/[country]/[lang]` (storefront catalog), `/[country]/[lang]/shop/[slug]` (product checkout with live quotes, recipient verification, and saved contacts), `/[country]/[lang]/orders` (order, contact, and family-link history), and `/[country]/[lang]/orders/[id]` (live SSE order view + in-browser preimage verifier).
- **Family Pay-for-Me:** `/[country]/[lang]/pay` and `/[country]/[lang]/pay/[slug]` (shareable request links with WhatsApp share and generated OpenGraph preview images).
- **Agent HTTP 402:** `/[country]/[lang]/agents` (interactive inspector), `POST /api/402/topup`, and `GET /api/402/orders/[id]`.

## Pricing, Liquidity & Real-Time Updates

- **Pricing & Liquidity:** `apps/worker` polls CoinGecko + Binance every 60 seconds (caching verified ticks for up to 7 days) and polls `fnn` `list_channels` every 30 seconds into `node_liquidity`.
- **Real-Time Delivery:** Database mutations emit `pg_notify('fibup_orders', ...)`, consumed by `apps/worker` for immediate wake-ups and by `apps/web`'s `OrderEventHub` singleton to stream live Server-Sent Events (`/api/orders/[id]/stream`) to browsers.
