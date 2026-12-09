# Fibup Architecture

Fibup separates the user-facing web app (`apps/web`) from the payment & fulfillment engine (`apps/worker`) across isolated Docker networks and distinct database packages:

- **`apps/web` (`app` network only):** Next.js 16 App Router UI + API routes + Better Auth (`anonymous`, `emailOTP`, `passkey`). Imports only `@workspace/db/web`, `@workspace/pricing`, `@workspace/providers/catalog`, `@workspace/fiber/hash`, and `@workspace/fiber/hex`. It has zero network route to `fnn` and never reads or writes encrypted preimages. Quotes and checkout are real; Fiber invoices are real testnet CKB.
- **`apps/worker` (`app` + `fiber` networks):** Connects to Postgres over TCP (`LISTEN/NOTIFY` on `fibup_orders` + fallback poll) and talks to `fnn` at `http://fnn:8227` (`172.31.210.10:8227`). Owns 32-byte preimage generation, AES-256-GCM encryption (`order.id` AAD), Fiber `new_invoice` / `settle_invoice` / `cancel_invoice`, inbound channel liquidity monitoring (`list_channels`), CoinGecko + Binance `CKBUSDT` price cross-checking, and idempotent fulfillment through Fibup's own dummy provider (`mock`).
- **Real-time updates:** Database mutations emit `pg_notify('fibup_orders', ...)`, consumed both by `apps/worker` for immediate wake-ups and by `apps/web`'s `OrderEventHub` singleton to push live Server-Sent Events (`/api/orders/[id]/stream`) to the browser.
