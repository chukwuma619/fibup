# Fibup Architecture

Fibup separates the user-facing web app (`apps/web`) from the payment and fulfillment engine (`apps/worker`) across isolated Docker networks and distinct Postgres logins.

## Trust Boundaries

- **`apps/web` (`app` network only):** Next.js 16 App Router UI, API routes, and Better Auth (`anonymous`, email and password, `passkey`). Imports only `@workspace/db/web`, `@workspace/pricing`, `@workspace/providers/catalog`, `@workspace/fiber/hash`, and `@workspace/fiber/hex`. It has zero network route to `fnn` and connects to Postgres as `fibup_web`, which can create orders and read public order status without accessing encrypted preimage columns or mutating Fiber/provider state.
- **`apps/worker` (`app` + `fiber` networks):** Connects to Postgres as `fibup_worker` over TCP (`LISTEN/NOTIFY` on `fibup_orders` + fallback poll) and talks to `fnn` at `http://fnn:8227` (`172.31.210.10:8227`). Owns 32-byte preimage generation, AES-256-GCM encryption (`order.id` AAD), Fiber `new_invoice` / `settle_invoice` / `cancel_invoice`, inbound channel liquidity monitoring (`list_channels`), CoinGecko + Binance `CKBUSDT` price cross-checking, and idempotent fulfillment through `MockProvider`. Schema migrations remain on the owner login (`MIGRATE_DATABASE_URL`).

## Web Routes & APIs

- **Storefront & Checkout:** `/[country]/[lang]` (storefront catalog), `/shop/[slug]` (product checkout with live quotes, recipient verification, and saved contacts), `/orders` (order, contact, and family-link history), and `/orders/[id]` (live SSE order view + in-browser preimage verifier).
- **Family Pay-for-Me:** `/pay` and `/pay/[slug]` (shareable request links with WhatsApp share and generated OpenGraph preview images).
- **Agent HTTP 402:** `/agents` (interactive inspector), `POST /api/402/topup`, and `GET /api/402/orders/[id]`.

## Pricing, Liquidity & Real-Time Updates

- **Pricing & Liquidity:** `apps/worker` polls CoinGecko + Binance every 60 seconds (caching verified ticks for up to 7 days) and polls `fnn` `list_channels` every 30 seconds into `node_liquidity`.
- **Real-Time Delivery:** Database mutations emit `pg_notify('fibup_orders', ...)`, consumed by `apps/worker` for immediate wake-ups and by `apps/web`'s `OrderEventHub` singleton to stream live Server-Sent Events (`/api/orders/[id]/stream`) to browsers.
