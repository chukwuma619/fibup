# Fibup Market Note

**Thesis:** Everyday prepaid top-ups and utility bills are the clearest consumer spend wedge for Nervos Fiber. Hold invoices turn a major failure mode in crypto top-up stores—unrefundable instant payments—into an automatic, zero-support refund guarantee.

## 1. Verified Customer Pain

- **Crypto checkouts cannot refund failed instant payments atomically:** Bitrefill's documented policy states Lightning payments cannot be reversed once settled; failed orders rely on post-settlement support tickets, store credit (within 30 days, or gift cards after 30 days), or delayed on-chain withdrawals.
- **Telco & utility vending outages are real:** Prepaid electricity vending outages hit Nigerian utility customers (e.g., Ikeja Electric and IBEDC outages reported in 2025). Fibup refuses to settle prepaid electricity hold invoices unless the 20-digit meter token is actually present—if no token is issued inside the hold window, the invoice cancels back to the buyer's wallet.

## 2. Nigeria Beachhead & Diaspora Wedge

- **Massive repeat utility market:** Nigeria recorded **179.41M active mobile subscriptions** (NCC, Dec 2025) and **~2M POS/banking agents** (including OPay `563k+` and Moniepoint `400k+`).
- **\$21.3B annual remittance habit:** Nigeria received **~\$21.3B** in remittances in 2024 (World Bank via The Stable Shift). World Bank Q3 2025 remittance data puts US→Nigeria cash transfers at `2.72%` average cost (Sub-Saharan Africa `8.46%`). Rather than competing as "cheaper cash," Fibup delivers **earmarked value in seconds** directly to a family phone or electricity meter.
- **Zero-wallet diaspora link (`/pay/[slug]`):** Family members in Nigeria create shareable request links with no crypto wallet or account, share on WhatsApp with generated OpenGraph cards, and diaspora relatives pay from their own Fiber wallet.

## 3. Honest Retention & Product Design

- **The retention challenge:** Ding reports **65M top-ups across 18M customers/year** (`~3.6` orders/customer/year average), showing cross-border top-ups alone can be episodic. Meanwhile, a 2025 survey of 500 migrant workers found **72%** sent airtime at least monthly.
- **Product response built into MVP:** To maximize repeat purchase per user, Fibup ships with **saved recipients** (`POST /api/recipients`), **one-tap reorders** (`/orders` & `/orders/[id]`), **scheduled holds** (`+2m / +15m / +30m`), and **zero-friction guest-to-passkey migration** (Better Auth `anonymous` → email/password or WebAuthn passkey).

## 4. Regional Expansion Case: Indonesia (BRI / MDI Ventures Fit)

- Indonesia mirrors Nigeria's prepaid mobile + utility agent dynamics at comparable scale: **Telkomsel reported 147.6M prepaid users**, and BRI's **AgenBRILink reached 1.19M agents** in 2025 selling mobile credit (_pulsa_) and prepaid electricity (_PLN_).
- Reloadly already lists Indonesian airtime operators, and local aggregators like Digiflazz support _pulsa_ and PLN token APIs—making Indonesia the natural second market once Nigeria's live aggregator integration is complete.

## 5. Honest Defensibility Assessment

- Atomic hold-invoice refunds can eventually be copied by Lightning or Fiber competitors.
- Fibup's durable edge rests on **speed to ecosystem lock-in**: being the first consumer spend layer on Fiber, verifiable preimage receipts, agent-accessible **HTTP 402** endpoints (`/api/402/topup`), and a wholesale POS agent liquidity network (see [`agent-network-design.md`](./agent-network-design.md)).
