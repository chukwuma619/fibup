# Agent & POS Reseller Network Design (Post-Hackathon)

> **Scope note:** This is a post-hackathon architecture and GTM design document. The current hackathon build ships the single-merchant retail checkout, pay-for-me family links (`/pay`), and HTTP 402 endpoint (`/api/402/topup`) backed by `MockProvider`.

## 1. Why Agent & POS Distribution Matters

In emerging prepaid markets, most airtime and utility volume flows through neighborhood agents rather than direct consumer apps:

- **Nigeria:** ~2 million banking/POS agents (including OPay `563,000+` and Moniepoint `400,000+`), earning `2.5%–4.5%` on airtime and `~2%` on utility bills.
- **Indonesia:** BRI's AgenBRILink reached `1.19 million` agents in 2025 selling _pulsa_ and _PLN_ electricity tokens.

Because retail airtime margins are thin (`~2%–3%`), scaling Fibup into a venture-grade payment business depends on moving wholesale volume through neighborhood agents and POS terminals.

## 2. How Fiber Network Fits Wholesale Reselling

1. **Wholesale float in CKB / RUSD:** Agents pre-fund or maintain Fiber channel capacity (CKB today, RUSD UDT channels post-hackathon to eliminate FX volatility) and settle top-ups in seconds with sub-cent routing fees.
2. **Atomic hold protection on every customer sale:** When a walk-in customer pays an agent cash for electricity or airtime, the agent terminal pays Fibup's Fiber hold invoice. If the upstream telco/disco fails, the invoice auto-cancels—so the agent's working capital is never trapped in failed-transaction float reversals.
3. **Instant tiered commission payouts via `sendKeysend`:** Modeled on tiered reseller networks (e.g., NivoltPay's `+0.5–1.0%` volume tiers), Fibup tracks monthly agent volume and streams commission rebates back to the agent's `fiberPubkey` via `FiberClient.sendKeysend`.
4. **Zero-setup receiving via Studio LSP JIT:** Retail buyers only send payments, so they never need inbound liquidity. When onboarding POS agents to _receive_ keysend rebates and cashout settlements, Studio LSP JIT channels provision inbound liquidity automatically on first payout.

## 3. Rollout Sequence

- **Phase 1 (Lagos / Abuja Pilot):** Onboard 10–25 existing POS operators using a lightweight agent tier on top of `/api/402/topup` + `user.fiberPubkey` profiles.
- **Phase 2 (RUSD Stable Float):** Pair RUSD UDT channels with live Nigerian aggregators (VTpass / Reloadly) so agent working capital stays dollar-pegged.
- **Phase 3 (Regional & Spend-Layer API):** Open the same HTTP 402 + keysend rebate rail to third-party Fiber wallets, worker apps, and Indonesian _pulsa_/PLN aggregators (Reloadly ID / Digiflazz).
