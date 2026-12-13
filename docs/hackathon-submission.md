# Fibup — CKBoost Hackathon Submission Copy

> **Note before pasting into CKBoost:**
>
> - Review and fill in the `[FILL IN]` items in **Q1 (Team update)**, **Q2 (Team name)**, and the optional personal note in **Q10 (Validation and traction)** before submitting.
> - Every claim below is verified against the codebase (`apps/*`, `packages/*`), `docs/`, and the project research notes. No live telco/utility aggregator is claimed—payments run on real Fiber testnet (`Fibt`) and fulfillment runs through `MockProvider`.
> - Copy the body text under each numbered heading directly into the matching CKBoost rich-text box.

---

## 1. Team update

> _Please list all members of your team if there are any changes from the Registration quest. Share what will each person contribute, and how do your skills complement one another? Team members do not need to be developers. If you are a single-person team, write N/A (we strongly advise you to bring someone onto your team)._

[FILL IN — If solo with no team changes from registration, enter `N/A`. Otherwise replace with your actual team roster, for example:]

- **[Member 1 Name — Role / Handle]:** Product architecture, Fiber hold-invoice integration, full-stack web & worker implementation (`apps/web`, `apps/worker`, `packages/*`), and Fiber testnet node operations.
- **[Member 2 Name — Role / Handle]:** [Actual contributions — e.g., user research, Nigerian aggregator outreach, merchant/POS pilot onboarding, documentation, or design QA.]

---

## 2. Team name

> _Share your team name. If you do not have one, enter "N/A"._

[FILL IN — Enter your registered team name, or `N/A`.]

---

## 3. Project overview

> _What are you building, who is it for, and what will users be able to do with it?_

**Fibup** is a non-custodial, pay-on-delivery storefront and API for mobile airtime, data bundles, prepaid/postpaid electricity, cable TV, eSIMs, and gift cards paid in CKB over Nervos Fiber Network.

It is built for three groups across multiple currencies and corridors:

1. **CKB / Fiber holders, travelers & remote earners** across **Nigeria (`NGN`), Ghana (`GHS`), Kenya (`KES`), the UK (`GBP`), France (`EUR`), and global `USD` buyers** who want to spend crypto directly on mobile top-ups, utility bills, travel eSIMs, and digital gift cards without routing through P2P cash-out desks first.
2. **Diaspora senders (in the UK, France/EU, North America, and globally) and their families** in Nigeria, Ghana, and Kenya—where a wallet-less family member generates a shareable request link and a relative abroad pays it in seconds from a Fiber wallet.
3. **AI agents and Fiber apps** that need a programmatic utility and eSIM/voucher spend rail over HTTP `402 Payment Required`.

With the current build, users can:

- Browse a localized storefront covering **5 countries (`NG`, `GH`, `KE`, `GB`, `FR`), 5 languages (`en`, `zh`, `fr`, `sw`, `ha`), 6 currencies (`NGN`, `GHS`, `KES`, `GBP`, `EUR`, `USD`), and 45 catalog products**—including local carriers and utilities (`MTN`/`Airtel`/`Glo`/`9mobile`/`IKEDC`/`DStv` in Nigeria; `MTN`/`Telecel`/`AT`/`ECG Ghana`/`DStv` in Ghana; `Safaricom`/`Airtel`/`KPLC`/`DStv`/`GOtv` in Kenya; `EE`/`O2`/`Vodafone`/`Three`/`Sky TV` in the UK; `Orange`/`SFR`/`Bouygues`/`Free`/`Canal+` in France), plus 4 travel eSIM regions and 10 digital gift-card brands—and lock a 10-minute CKB quote powered by worker-verified CoinGecko and Binance rates.
- Verify a recipient number, electricity meter, or TV smartcard before checkout (`POST /api/verify-recipient`), pick immediate or scheduled delivery (`+2m`, `+15m`, or `+30m`), and save contacts for one-tap reordering.
- Pay a real Fiber testnet (`Fibt`) **hold invoice** from their own Fiber wallet ([Fiber Studio](https://getfiberstudio.com) + Studio LSP) or test the multi-hop hold flow in one click via an optional capped testnet demo buyer node (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`).
- Watch the dual-track live timeline (`Fiber Hold Invoice` + `Delivery Status`) update over Server-Sent Events (`/orders/[id]`), verify settlement mathematically in the browser (`ckb_hash(preimage) == payment_hash`) bound to a meter token or provider reference, or see an automatic hold-invoice cancellation refund if delivery fails.
- Create wallet-less `/pay/[slug]` family request links with WhatsApp sharing and OpenGraph preview cards, or trigger `POST /api/402/topup` via the `/agents` inspector or CLI (`bun run agent-402`).

_(Current sandbox boundary: all Fiber invoices, HTLC holds, settlements, and cancellations execute against a real Fiber testnet `fnn` node, while upstream telco/utility fulfillment is simulated deterministically by `MockProvider` until live aggregator credentials are connected post-hackathon.)_

---

## 4. Problem or pain point

> _What real-world problem are you solving? Explain how real, painful, frequent or costly it is, and how people deal with it today._

Two problems collide when people try to buy everyday mobile top-ups or prepaid electricity with fast crypto rails:

1. **Instant crypto checkouts settle before delivery, making failed orders painful to refund.** Bitrefill's own documentation states that Lightning payments cannot be reversed once settled. When a carrier, voucher supplier, or biller fails an order after settlement, the customer does not get their wallet balance back automatically—on Bitrefill, refunds go to Store Credit (where USD/EUR balances are generally non-withdrawable to external crypto wallets, and BTC Store Credit reimbursements incur withdrawal fees such as `200 sats` on Lightning or `0.0004 BTC` on-chain), or require support tickets within 30 days (gift cards only after 30 days). Similarly, Coinsbee routes crypto checkouts through third-party gateways (CoinGate, NOWPayments, MixPay), so expired or failed invoices require opening manual support tickets with the gateway rather than automatic wallet recovery.
2. **Telco and utility vending failures happen frequently across our African prepaid corridors right as household spend grows:**
   - **Nigeria (`NGN`):** **179.41 million active mobile subscriptions** (NCC, Dec 2025), an up-to-**50%** NCC telecom tariff adjustment in January 2025 (first since 2013: voice floor `₦6.40 → ₦9.60/min`, SMS `₦4 → ₦6`, proportional 1GB data increases), and **NERC's Meter Acquisition Fund (`Order No. NERC/2026/121`, `₦30B` Tranche C free-meter rollout)** shifting more households onto prepaid tokens alongside documented 2025 Ikeja Electric and IBEDC vending disruptions.
   - **Ghana (`GHS`):** **42M+ mobile connections** and documented **Electricity Company of Ghana (ECG)** prepaid vending platform glitches that left customers debited without receiving tokens, forcing manual recovery across banks, telcos, or ECG support desks.
   - **Kenya (`KES`):** Recurring **Kenya Power (KPLC)** prepaid token vending outages and SMS delays, where M-Pesa and bank-app buyers pay upfront and end up waiting on backlogs or `*977#` recovery instead of getting instant tokens or refunds.
   - **Cross-border & traveler friction (`GBP`, `EUR`, `USD`):** Diaspora relatives in the UK/France/North America paying family mobile/power bills face remittance fees or P2P delays, while travelers buying eSIMs and gift cards face irreversible settlements on incumbent crypto stores whenever a voucher or activation fails.

When a vend hangs or returns no meter token, buyers do not want store credit trapped on a merchant site; they need their money back immediately so they can try another biller.

Today, crypto-holding locals and diaspora senders deal with this in one of two ways:

- **Cash out crypto through P2P desks or exchanges** into a local bank app (OPay, Moniepoint, commercial banks) and then pay the bill—adding FX spread, bank transfer friction, and counterparty or account-freeze risk; or
- **Use incumbent crypto voucher stores** and accept manual refund friction whenever an operator fails.

Fibup fixes the checkout mismatch at the protocol layer: a Fiber hold invoice holds the payment in flight, only calls `settle_invoice` after confirmed delivery (and for prepaid electricity, strictly after the 20-digit meter token is present), and calls `cancel_invoice` so failed orders return straight to the sender's wallet automatically.

---

## 5. Value proposition

> _In a sentence or two, explain the main benefit or outcome users will get. Focus on what improves for them, rather than the technical features._

Top up mobile airtime, data, electricity, or TV with CKB and pay only when delivery actually goes through—if the carrier or meter fails, your money returns automatically to your wallet with no support tickets or trapped store credit. Families can also send a link over WhatsApp without needing a crypto wallet at all, while a relative abroad pays the bill in seconds.

---

## 6. Target audience

> _Describe the specific people or organisations you are building for. What are their needs, and who is not your intended user?_

### Intended users and their needs

- **Primary beachhead — West & East African diaspora senders (in the UK, France/EU, North America) and local CKB/crypto earners (in Nigeria, Ghana, Kenya):** People who already hold crypto or earn online, pay recurring household bills (`$3–$25` airtime, data bundles, prepaid electricity on `IKEDC/EKEDC/AEDC`, `ECG`, `KPLC`, and pay-TV across `NGN`, `GHS`, `KES`), and want direct delivery without cashing out via P2P first or risking trapped funds on failed vends.
- **Crypto-native consumers & international travelers (`GBP`, `EUR`, `USD`):** Users in the UK, France, and worldwide spending CKB on local mobile top-ups (`EE/O2/Vodafone/Three`, `Orange/SFR/Bouygues/Free`), **travel eSIMs** (Nigeria, Africa Regional, UK & Europe, Global), and **digital gift cards** (Apple, Amazon, Steam, PlayStation, Netflix, Spotify, Google Play, Uber).
- **Wallet-less family requesters (`/pay/[slug]`):** Household members in Nigeria, Ghana, or Kenya who have WhatsApp and a phone or prepaid meter number, have zero crypto knowledge or wallet setup, and simply want an easy link a relative abroad can pay.
- **Autonomous AI agents and Fiber ecosystem apps:** Wallets, games, or earning apps paying users in CKB (or bots buying eSIMs/data/gift cards autonomously) that want an API-keyless HTTP `402` endpoint with delivery-gated settlement.
- **Post-hackathon retail distribution — Neighborhood POS / bill-payment agents:** In emerging markets, most prepaid volume runs through human agents (Nigeria has ~2 million POS/banking agents; Indonesia's AgenBRILink reached 1.19 million agents in 2025). Once live aggregators and RUSD channels are integrated, agents need fast wholesale settlement without losing working capital to stuck provider reversals.

### Who is NOT our intended user

- **Cash-to-cash remittance senders:** Users trying to send physical local currency or bank deposits for general spending. Traditional US→Nigeria cash remittance corridors already average ~2.72% (World Bank Q3 2025); Fibup delivers earmarked airtime, data, eSIMs, gift cards, and utility tokens, not cash payouts.
- **Card-only or local-bank-only buyers:** A family _requester_ needs no wallet, but the _payer_ must hold CKB (or later RUSD) on Fiber. People who only have a debit card or bank/MoMo app are already well served by local fintechs like OPay, MTN MoMo, or M-Pesa.
- **High-value B2B or treasury transfers:** Single orders are capped at `₦200,000` (NGN-equivalent via `toNgn` across all currencies) to protect working-capital float; Fibup is built for retail and SME utility top-ups, not large cross-border FX settlement.

---

## 7. Market research and size

> _What research have you conducted with potential users or other sources? Estimate your Total Addressable Market, Serviceable Addressable Market and Serviceable Obtainable Market, and explain your assumptions._

### Research conducted

We conducted desk and market-benchmark research across public industry filings, carrier/regulator reports, incumbent product documentation, and Nigerian reseller pricing schedules:

- **Incumbent failure modes & scale:** Reviewed refund policies and pricing across Bitrefill (Lightning payments cannot be reversed once settled; USD/EUR Store Credit non-withdrawable; BTC withdrawals carry fees; `10,000+` brands, `900+` carriers, Lightning at `~5%` of 2025 volume per CEO Sergej Kotliar, `~$4.6M` third-party revenue estimate via Kona Equity), Coinsbee (third-party gateways CoinGate/NOWPayments/MixPay requiring gateway support tickets for failed/expired orders), and Bitnob (custodial NGN/BTC/USDT super-app in Nigeria); Ding's annual metrics (`65M` top-ups/year across `18M` customers) and 2021 Global Prepaid Index (`36%` of expats sent prepaid credit to family; `93%` of prepaid expats also sent/received remittances); Reloadly's operator footprint (`800+` operators in `170+` countries); a 2025 survey of 500 migrant workers (`72%` sending airtime at least monthly, small-sample caveat); and PLDT Global's OFW survey (`90%` of Middle East OFWs sending load home).
- **Multi-country Africa corridors & crypto adoption (`NG`, `GH`, `KE`):**
  - **Nigeria (`NGN`):** Chainalysis Global Crypto Adoption Index ranked Nigeria **#2 globally** in 2024 (`$59B` on-chain value, Jul 2023–Jun 2024) and **over `$92.1B`** in 2024–2025 (~3× South Africa), leading Sub-Saharan Africa's **`>$205B`** (~52% YoY) where **over 8% of value is retail transfers under `$10,000`** (vs. ~6% globally). Remittances reached **`~$21.3B`** in 2024; NCC reported **179.41M active mobile lines** (Dec 2025) and a Jan 2025 **50% telecom tariff hike**, alongside NERC's **`₦30B` Tranche C** prepaid meter rollout and `~2M` POS agents (OPay `563k+`, Moniepoint `400k+`). Published reseller benchmarks: VTpass (`2–3%` airtime; `₦100` retail electricity convenience fee), Paybeta (`2.25–2.5%`), Epaybillz/VTU Africa (`2.3–3%`), NivoltPay (`2.5–3.5%`), OPay agents (`3–4.5%` airtime / `2%` bills), Reloadly API docs (`3%` intl airtime, `7.5%` example gift card).
  - **Ghana (`GHS`):** Surpassed **42M mobile connections** (MTN `>70%` share, followed by Telecel and AT); formal remittances grew from `~$4.6B–$6.6B` (2024) to **`~$7.8B` by end of 2025** (~6% of GDP; `>$11B` including informal flows), alongside documented ECG prepaid vending disruptions.
  - **Kenya (`KES`):** Formal diaspora remittances reached **`$4.95B` in 2024** and crossed **`$5B+` in 2025** (Kenya's #1 FX earner, ahead of tea, coffee, and tourism, with North America accounting for >40%), alongside KPLC prepaid token SMS delays/outages.
  - **Corridor transfer costs:** World Bank _Remittance Prices Worldwide_ (Q3 2025) puts the global `$200` remittance average at **6.36%–6.49%** (banks ~14.9%, MTOs ~4.7%, Sub-Saharan Africa `8.46%`, US→Nigeria cash `2.72%`).
- **Global Travel eSIMs & Digital Gift Cards (`GB`, `FR`, `USD` + global catalog):** **Juniper Research** estimates global travel eSIM package revenue surged 85% from `$989M` (2024) to **`$1.8B` in 2025**, with total eSIM connections growing 30% YoY from `1.2B` (2025) to `1.5B` (2026), and **GSMA Intelligence** tracking smartphone eSIM penetration doubling from `5%` (end 2025) to `10%` (end 2026). **Future Market Insights / IMARC Group** estimate the global digital gift-card market at **`$513B–$534B` in 2025**, growing to **`$590B–$600B+` in 2026**.
- **Regional Phase-3 expansion benchmark (Indonesia):** Verified Telkomsel's `147.6M` prepaid base, BRI AgenBRILink's `1.19M` agents selling _pulsa_ and _PLN_ electricity in 2025, and API readiness via Reloadly and Digiflazz.
- **Fiber ecosystem scan:** Checked Nervos Talk for existing Fiber use cases—no airtime, utility, eSIM, or gift-card spend layer exists yet (`fiber-checkout` is a generic merchant checkout primitive).

### TAM / SAM / SOM estimates (all market projections below are explicitly labeled estimates)

- **TAM (Global digital prepaid airtime/utility top-ups + travel eSIMs + digital gift cards):** Anchored on all three verticals already in Fibup's catalog: global prepaid reloads (Ding alone processes `65M` top-ups/year; Reloadly spans `800+` telcos in `170+` countries), global travel eSIMs (**`$1.8B` revenue in 2025**, Juniper Research), and digital gift cards (**`$513B–$534B` market in 2025**, FMI/IMARC). Net merchant/reseller margin across global digital prepaid airtime, utilities, eSIMs, and e-gift cards represents a **multi-billion-dollar annual fee pool**.
- **SAM (Crypto-paid top-ups/eSIMs/vouchers + earmarked diaspora & crypto-earner utility spend across Fibup's live corridors `NG`, `GH`, `KE`, `GB`, `FR`):** Anchored on (a) Bitrefill's crypto top-up/voucher baseline (`~$4.6M` third-party estimated revenue) plus growing crypto travel-eSIM demand, and (b) **`~$34B+` in combined annual formal remittances across Fibup's three shipped African corridors (`NG ~$21.3B + GH ~$7.8B + KE ~$5.0B`)** alongside Nigeria's `>$92.1B` retail-heavy crypto volume. Assuming **1%–3%** of that `$34B` 3-country corridor base (plus local crypto-earner utility spend) is earmarked into airtime, data, power, and TV yields **`$340M–$1.02B/yr` in GMV**, or **`~$10M–$31M/yr` in addressable net revenue** at a `3%` blended take rate—before adding UK/France/global eSIM and gift-card volume.
- **SOM (12–18 month reachable volume on Fiber, estimate):** Combining Fiber wallet holders (Fiber Studio cohort), UK/France/North America diaspora `/pay/[slug]` links into Nigeria/Ghana/Kenya, global travel eSIM/gift-card buyers, HTTP `402` agents, and an initial 10–25 agent Lagos/Abuja POS pilot, a realistic Year-1 target is **300–1,000 orders/day** post-mainnet launch. At `1,000` orders/day, conservative airtime-only net revenue (`$5` ticket × `~3%` = `~$0.15/order`) is **`~$4,500/mo` (`~$54,000/yr`)**; with a realistic multi-product mix including `$15` electricity bills (`~$0.30/order`), `$10–$20` travel eSIMs, and `$25` gift cards (`~$1.88/order` per Reloadly docs example), `1,000` orders/day yields roughly **`~$150,000–$250,000/yr` in gross profit**.

---

## 8. Competition and differentiation

> _What alternatives or competitors do users have today? Why is now a good time for your product, and what could make it difficult for others to copy or replace?_

### Alternatives today

- **Bitrefill (crypto incumbent):** Broad catalog (`10,000+` brands, `900+` carriers) and already offers x402 on Lightning, with Lightning at `~5%` of its 2025 payment volume. Weaknesses: settles Lightning immediately (failed orders go to Store Credit where USD/EUR is non-withdrawable and BTC withdrawals charge fees, or 30-day support tickets) and has no Nervos Fiber integration.
- **Coinsbee (crypto voucher incumbent):** Wide global gift-card/top-up catalog processed via external gateways (CoinGate, NOWPayments, MixPay). Weaknesses: expired or failed payments require manual support tickets with the third-party payment gateway, and there is no Fiber or atomic refund flow.
- **Bitnob (Nigerian custodial crypto super-app):** Lets Nigerians buy airtime, data, and electricity from custodial NGN/BTC/USDT balances. Weaknesses: Nigeria-centric and fully custodial with KYC/account setup required, cannot be paid non-custodially from external Fiber wallets, has no wallet-less `/pay/[slug]` cross-border request link, and offers no permissionless HTTP `402` agent endpoint.
- **Ding & Reloadly (fiat top-up & API incumbents):** Deep global carrier coverage, fiat payment rails only. Reloadly is a future multi-country B2B fulfillment partner (`NG`, `GH`, `KE`, `GB`, `FR`, gift cards) rather than an end-consumer competitor on Fiber.
- **OPay, Moniepoint, MTN MoMo & M-Pesa (local fiat incumbents):** Instant and deeply entrenched domestically (e.g., `~2M` Nigerian POS agents, ubiquitous MoMo/M-Pesa in Ghana/Kenya), but isolated to single-country fiat rails—no CKB/Fiber payment option and no unified multi-currency diaspora crypto checkout across West/East Africa and Europe.
- **Generic Fiber checkouts (`fiber-checkout`):** Built as general-purpose merchant checkout primitives rather than a localized **5-country, 6-currency, 5-language** utility storefront with verified recipient lookup, scheduled meter holds, diaspora `/pay/[slug]` OpenGraph links, and multi-biller resilience.

### Why now

Nervos Fiber (`fnn` `0.10.1`) now exposes working **hold invoices** (`new_invoice` with `payment_hash` only, `settle_invoice`, `cancel_invoice`) and multi-hop routed payments, and wallets like **Fiber Studio** now support cross-chain Bitcoin Lightning ↔ Fiber atomic swaps—meaning Fibup can tap existing Lightning spenders as well as CKB holders while RUSD stablecoin channels come online. At the same time, West & East Africa's `>$34B` combined remittance inflows, Nigeria's `>$92.1B` retail-heavy crypto volume and 50% telecom tariff hike, and `$1.8B` surging travel eSIM adoption create strong demand for a single non-custodial multi-currency spend layer.

### Defensibility (honest assessment)

Atomic hold-invoice auto-refunds are Fibup's clearest technical wedge, **but hold invoices are a protocol primitive that Bitrefill or future Fiber merchants can eventually copy**. Long-term defensibility cannot rest on refunds alone; it comes from:

1. **Distribution lock-in inside Fiber wallets and dApps** as the default spend sink (API + checkout).
2. **Diaspora family habit and saved recipient graphs** built through zero-wallet `/pay/[slug]` WhatsApp requests and one-tap reorders.
3. **Agent-ready HTTP `402` infrastructure** and **local POS agent + licensed Nigerian aggregator relationships**, which take operational trust, KYB compliance, and local float management to replicate.

---

## 9. Product-market fit

> _What evidence or assumptions suggest users will adopt and keep using your product? How might you tell whether it is becoming part of their regular activity, beyond temporary incentives?_

### Evidence and honest retention analysis

- **Strong cross-border & necessity demand:** Ding's 2021 survey found `36%` of expats sent prepaid credit home and `93%` of prepaid expats sent/received remittances; a 2025 survey of 500 migrant workers found `72%` sent airtime at least monthly; PLDT Global found `90%` of Middle East OFWs sent load home. Unlike speculative DeFi, phone data and prepaid electricity are recurring monthly household obligations.
- **The honest retention gap we must overcome:** Ding's aggregate volume (`65M` top-ups across `18M` customers/year = `~3.6` orders per customer/year) shows that cross-border airtime alone can be occasional unless paired with domestic repeat habits.
- **Product choices designed specifically for repeat frequency:** Fibup does not rely on token rewards. Instead, we built **saved recipients** (`POST /api/recipients`), **one-tap reorders** (`/orders`), **scheduled top-ups** (`+2m / +15m / +30m` today, recurring bills once Fiber supports pre-authorization), **prepaid electricity and TV** (larger, stickier household tickets than airtime alone), and **guest-to-passkey migration** so repeat checkouts take under 10 seconds.

### How we will measure real PMF (without temporary incentives)

Once live aggregators replace `MockProvider`, real adoption will be measured strictly by unsubsidized usage metrics:

- **30-day and 60-day repeat buyer retention:** Target `>= 2–3` orders per active payer/month (beating Ding's `~3.6`/yr cross-border average).
- **Saved-recipient reuse share:** Percentage of repeat orders triggered from saved phone numbers or meter numbers rather than fresh entry.
- **`/pay/[slug]` organic conversion & repeat rate:** Share of WhatsApp-shared family requests paid within 10 minutes, and whether the same requester-payer pair recurs next month.
- **Organic HTTP `402` repeat volume:** Automated agent or partner wallet calls continuing without fee waivers or campaign rewards.

---

## 10. Validation and traction

> _If you have conducted any real-world testing or validation during the hackathon period, please share further details._

During the hackathon period, validation focused on end-to-end protocol correctness on **live Fiber testnet (`Fibt`)**, failure-mode resilience, and judge-reproducible execution:

- **Live Fiber testnet (`fnn` `0.10.1`) hold-invoice verification:** Validated `new_invoice` hold creation (omitting `payment_preimage`), `Inflight` (`Received`) HTLC hold detection, post-delivery `settle_invoice`, automatic `cancel_invoice` refunds on provider errors and late incoming HTLCs, and multi-hop routing (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`) with `send_payment` `dry_run` fee previews.
- **Automated money-safety test suite (`23/23` tests passing):** Verified across `@workspace/db` (1), `@workspace/fiber` (4), `@workspace/pricing` (3), `@workspace/providers` (4), and `@workspace/worker` (11). The 11 worker tests specifically prove AES-256-GCM preimage AAD binding and post-settlement wiping, pre-delivery non-settlement, late-payment cancellation, `Africa/Lagos` midnight timeout `request_id` requery, scheduled holds past the 10-minute quote TTL, prepaid electricity refusal to settle without a 20-digit meter token, and order/open-hold caps.
- **Runnable judge verification scripts & interactive tools:** Built and verified `bun run hold-spike`, `bun run agent-402` (`POST /api/402/topup` → `dryRunPayment` → `sendInvoicePayment` → `ckb_hash(revealedPreimage) === paymentHash`), `/agents` interactive inspector, and the in-browser Cryptographic Receipt Verifier with a `Tamper 1 byte` check.
- **Honest scope boundary:** No live telco or electricity aggregator is connected in this hackathon submission (`MockProvider` simulates upstream delivery deterministically), so we have not yet processed real-money Naira airtime/meter deliveries.

[OPTIONAL — ADD YOUR PERSONAL VALIDATION HERE before submitting: e.g., number of real Fiber Studio users who tested your live URL, conversations with Nigerian diaspora senders or POS agents, or live testnet transactions completed on your VPS.]

---

## 11. User experience, onboarding and go-to-market

> _How will users discover, understand and start using your product? Describe the onboarding steps, how you will make the experience easy to use, and your plans to reach and acquire users._

### User experience & onboarding (zero login wall)

1. **Instant localized storefront (`/[country]/[lang]`):** Visitors land directly on a storefront auto-detected to their country, language, and currency (`ng`, `gh`, `ke`, `gb`, `fr`; `en`, `zh`, `fr`, `sw`, `ha`; `NGN`, `GHS`, `KES`, `GBP`, `EUR`, `USD`) with manual switching in the header. Better Auth's `anonymous` plugin silently assigns a database-backed guest session—no sign-up modal blocks checkout.
2. **Verify target & lock quote (`/shop/[slug]`):** The buyer selects airtime, data, electricity, TV, eSIM, or a gift card, enters or clicks a saved recipient, optionally runs **Verify** (`/api/verify-recipient`) to check a meter/smartcard name, picks immediate or scheduled delivery (`+2m`, `+15m`, `+30m`), and locks a 10-minute CKB quote clearly labeled with the mainnet spot source.
3. **Pay from your wallet or 1-click demo (`/orders/[id]`):** Buyers scan the QR code or copy the hold invoice into Fiber Studio (or click **Pay with Hosted Demo Wallet** on testnet to route a capped faucet payment via Studio LSP). Plain-language status badges explain `"Held in flight"` instead of raw HTLC jargon.
4. **Live dual-track proof:** Two side-by-side tracks stream over SSE (`Fiber Hold Invoice` vs. `Delivery Status`). Successful orders display the meter token / voucher / eSIM QR plus an interactive **Cryptographic Receipt Verifier**; failed orders clearly confirm automatic wallet refund.
5. **Optional progressive account upgrade:** At any time, a guest can link an email/password or a WebAuthn **Passkey** (Face ID / Touch ID), and Better Auth's `onLinkAccount` hook migrates all prior orders, saved recipients, and `/pay` links onto the permanent account.

### Go-to-market & user acquisition

1. **Wallet-less WhatsApp viral loop (`/pay/[slug]`):** A family member in Nigeria, Ghana, or Kenya with zero crypto wallet opens `/pay`, picks a local carrier or electricity meter in `NGN`, `GHS`, or `KES`, and sends the link on WhatsApp (complete with dynamic OpenGraph preview cards showing item, recipient, and amount). A relative in the UK, France, North America, or anywhere clicks and pays from Fiber at **zero paid CAC**.
2. **Fiber ecosystem spend-sink & Lightning swap funnel:** Partner with Fiber wallets (starting with Fiber Studio) and Nervos community apps so users who hold or earn CKB have a built-in button to spend it on local airtime, bills, travel eSIMs, and gift cards—and leverage Fiber Studio's cross-chain Bitcoin Lightning ↔ Fiber atomic swaps so existing Lightning users can pay Fibup invoices without an exchange deposit.
3. **Developer & AI agent distribution (`/agents`, `/api/402/topup`):** Publish the API-keyless HTTP `402` endpoint (supporting all 6 currencies) so autonomous agents, travel/messaging bots, and scripts can programmatically buy top-ups and eSIMs.
4. **Post-hackathon POS reseller pilot:** Onboard an initial cohort of 10–25 existing POS operators (Lagos/Abuja first) once a live aggregator and RUSD channels are active, then expand the POS network across Ghana, Kenya, and Indonesia.

---

## 12. Revenue model and sustainability

> _How could the product generate revenue and cover its ongoing costs? Describe your pricing or revenue model, and any known assumptions about margins, customer acquisition costs or reliance on token incentives._

### Pricing and revenue model

Fibup earns on every completed transaction from two sources:

1. **2% checkout spread across all 6 currencies** (`faceFee` in `apps/web/lib/markets.ts`, minimum `₦10` on `NGN` or `1` unit on `GHS`, `KES`, `GBP`, `EUR`, and `USD`) applied on top of live CoinGecko/Binance cross-checked rates.
2. **Aggregator / reseller commissions** (post-hackathon live integration), backed by published benchmark rates:
   - **Airtime:** Nigerian published reseller/agent benchmarks span `2%–4.5%` (VTpass `2%–3%`, Paybeta `2.25%–2.5%`, Epaybillz/VTU Africa `2.3%–3%`, NivoltPay `2.5%–3.5%`, OPay agents `3%–4.5%`), with Reloadly covering cross-border airtime/data across `NG`, `GH`, `KE`, `GB`, and `FR` (`3%` international vs. `1%` local docs example).
   - **Gift cards, travel eSIMs & utility bills:** Reloadly documentation illustrates `7.5%` discounts on sample gift cards (`1%` sender fee) and service fees on electricity where operator discounts are `0%`; in Nigeria, VTpass charges a standard `₦100` retail electricity convenience fee (often waived/adjusted for API partners), confirming users already expect small biller checkout fees alongside Fibup's `2%` spread.

### Unit-economics assumptions & product mix (illustrative estimates)

- **Airtime baseline (`$5` ticket, `~3%` combined net):** `~$0.15` gross profit/order → `1,000` orders/day = **`~$4,500/month`**.
- **Utility bill (`$15` ticket, `2%` fee):** `~$0.30` gross profit/order → `1,000` orders/day = **`~$9,000/month`**.
- **Gift card & travel eSIM mix (`$25` ticket, `~7.5%` gift-card docs example):** `~$1.88` gross profit/order → `1,000` orders/day = **`~$56,400/month`**.

Airtime alone is a thin-margin acquisition wedge. Long-term sustainability rests on **higher-margin global/diaspora mix** (travel eSIMs in a `$1.8B` market growing 85% YoY, gift cards, diaspora international discount tiers, utility fees) and **POS agent wholesale volume**.

### Ongoing costs, CAC, and zero reliance on token incentives

- **Payment & refund costs stay near zero:** On Fiber Network, routing fees (default max `0.5%`) are paid by the **sender**, not deducted from Fibup's invoice. Hold-invoice auto-cancellations eliminate manual support overhead and on-chain refund gas.
- **Operating costs:** Standard VPS hosting for `fnn` + `apps/worker` + Postgres, Vercel web hosting, KYB/aggregator API maintenance, and working-capital float parked with local aggregators (plus FX rebalancing from CKB/RUSD to NGN).
- **Customer acquisition cost (CAC):** Kept organically low through `/pay/[slug]` WhatsApp links (where recipients acquire payers for free) and wallet integrations.
- **Zero dependency on token incentives:** Fibup's unit economics require no token emissions or subsidies. Any future `sendKeysend` cashback or agent tier rebate is funded strictly out of existing reseller margin.

---

## 13. Fiber use and system design

> _Explain how your product uses Fiber and why it is relevant to the solution. Describe the main user flow and how the key parts of the system work together._

### Why Fiber Network is essential here

Standard on-chain or non-hold lightning payments force the merchant to receive funds before calling the telco API—creating permanent refund friction whenever a biller fails. Fibup relies directly on Fiber primitives so payment finality matches delivery finality:

- **Hold invoices (`new_invoice` with `payment_hash` only, `settle_invoice`, `cancel_invoice`):** `packages/fiber/src/rpc.ts` enforces `assertNoPreimage(params)` when creating invoices. The merchant `fnn` holds incoming HTLCs in `Received` state (`Inflight` on the sender's wallet) without being able to claim funds until `apps/worker` explicitly supplies the preimage—or auto-refunds cleanly via `cancel_invoice`.
- **Cryptographic preimage receipts (`ckb_hash` / `sha256`):** Because the 32-byte preimage is only released to `fnn` after provider confirmation, `hash(preimage) == payment_hash` serves as a client-verifiable settlement proof (`packages/fiber/src/hash.ts` using `@noble/hashes` `blake2b` with `ckb-default-hash` personalization) paired with the provider reference or 20-digit electricity meter token.
- **Multi-hop routing & fee preview (`send_payment` with `dry_run: true`):** Payments route through intermediary LSP liquidity (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`), allowing buyers and HTTP `402` agents to preview routing fees and hops before committing funds.
- **Future Fiber primitives already wired into the client/profile:** `FiberClient.sendKeysend` is implemented for future margin-funded CKB cashback and POS agent payouts (`user.fiberPubkey`), and `RUSD` UDT channels solve CKB checkout price volatility post-hackathon.

### System components & main user flow

```
Browser / AI Agent ──▶ apps/web (Next.js 16, fibup_web role, app network ONLY)
                              │
                              ▼  (Postgres LISTEN/NOTIFY: fibup_orders)
                       packages/db (Postgres 16 + Drizzle)
                              ▲
                              │
                       apps/worker (fibup_worker role, app + fiber networks)
                          ├──▶ fnn JSON-RPC (http://fnn:8227, private fiber network)
                          ├──▶ CoinGecko + Binance price poller (<=5% divergence gate)
                          └──▶ TopupProvider (MockProvider today; VTpass/Reloadly next)
```

1. **Order creation (`apps/web` → `packages/db`):** `apps/web` checks cached rate ticks, validates limits (`MAX_ORDER_AMOUNT_NGN = 200,000`, `MAX_OPEN_HOLDS_PER_PAYER = 3`, `MAX_OPEN_HOLDS_PER_RECIPIENT = 1`), inserts an order in `creating_invoice`, and notifies Postgres (`pg_notify('fibup_orders')`). `apps/web` never connects to `fnn` and uses the restricted `fibup_web` DB role.
2. **Hold invoice minting (`apps/worker` → `fnn`):** The worker generates a random 32-byte preimage, encrypts it with AES-256-GCM using `APP_SECRET` and `order.id` as Additional Authenticated Data (AAD), and calls `fnn` `new_invoice` with `payment_hash` only (`expiry = 4500s`, `final_expiry_delta = 4 hours`).
3. **Hold window & safe timing:** Release `fnn` enforces a `160`-minute minimum `final_expiry_delta` and auto-fails TLCs inside a `~161`-minute safety buffer. With a 4-hour `final_expiry_delta`, Fibup has a `~79`-minute usable hold window—capping holds at `59` minutes (`MAX_SAFE_HOLD_MS`) and scheduled deliveries at `50` minutes (`MAX_SCHEDULE_LEAD_MS`), with a `10`-minute quote lock (`QUOTE_TTL_MS`) and `5`-minute default execution deadline (`DEFAULT_HOLD_DEADLINE_MS`).
4. **Payment & delivery gating:** Once `get_invoice` reports `Received` (and `deliver_at` is reached for scheduled top-ups), the worker checks `quote_expires_at` (cancelling late payments immediately without calling the provider), stamps a single `Africa/Lagos` `request_id`, and calls `MockProvider.purchase`.
5. **Settle or auto-refund:**
   - **Confirmed delivery** (plus non-empty 20-digit meter token for prepaid electricity) → `settle_invoice(payment_hash, preimage)` → Fiber moves to `Paid`, preimage is revealed to the receipt, encrypted ciphertext is wiped, SSE notifies the UI.
   - **Explicit failure or timeout before vend** → `cancel_invoice(payment_hash)` → Fiber moves to `Cancelled` and returns the HTLC to the buyer's wallet.
   - **Submitted vend still unresolved at deadline** → `beginCapture` settles (`reconciling`) and keeps requerying the same `request_id` so Fibup never loses both money and fulfilled inventory.

---

## 14. Technical implementation and roadmap

> _What is your current technical stack, and which CKB or Fiber tools, scripts or SDKs are you using? Explain what already works, what is mocked or incomplete, and what you plan to build next._

### Current technical stack & CKB/Fiber tooling

- **Monorepo & runtime:** Bun `1.2.15`, Turborepo, TypeScript (`packages/db`, `packages/fiber`, `packages/pricing`, `packages/providers`, `apps/web`, `apps/worker`).
- **Frontend & auth:** Next.js `16.4.6` (App Router + Turbopack), React `19.3.1`, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Better Auth (`better-auth` + `anonymous` guest sessions with `onLinkAccount` + email/password + `@better-auth/passkey`), SSE live streaming (`OrderEventHub`).
- **Database & infra:** Postgres 16 + Drizzle ORM (`packages/db`) with split DB permissions (`fibup_web` vs. `fibup_worker`), Docker Compose (`infra/docker-compose.yml`), Caddy 2.8 (`infra/Caddyfile`).
- **CKB / Fiber tools & scripts:**
  - `nervos/fiber:0.10.1` (`fnn` testnet node configured via `infra/fnn/config.testnet.yml`, currency `Fibt`).
  - Typed Fiber JSON-RPC client (`packages/fiber/src/rpc.ts`) implementing `new_invoice` (with strict `assertNoPreimage` hold enforcement), `get_invoice`, `settle_invoice`, `cancel_invoice`, `parse_invoice`, `list_channels`, `send_payment` (both `dry_run: true` and live), and `sendKeysend`.
  - `@noble/hashes` (`blake2b` with `ckb-default-hash` personalization and `sha256` in `packages/fiber/src/hash.ts`) for client-side cryptographic preimage proof verification.
  - CLI verification scripts: `scripts/hold-spike.ts` (`bun run hold-spike`) and `scripts/agent-402-demo.ts` (`bun run agent-402`).
  - Recommended external buyer wallet & LSP: **Fiber Studio** + **Studio LSP**.

### What already works today (real, verified)

- Full Fiber testnet hold-invoice lifecycle (`creating_invoice → awaiting_payment → purchasing → settling/refunding → delivered/refunded`) wired end-to-end across web, Postgres, worker, and `fnn`.
- Multi-hop routing with `send_payment` `dry_run` fee preview and optional hosted testnet demo buyer (`Demo Buyer fnn → Studio LSP → Fibup Merchant fnn`).
- Live CoinGecko + Binance `CKBUSDT` price poller with `<=5%` divergence circuit breaker and 7-day tick cache.
- Localized storefront (45 products across airtime, data, eSIMs, gift cards, prepaid/postpaid electricity, cable TV), recipient lookup (`/api/verify-recipient`), saved contacts (`/api/recipients`), scheduled delivery holds, guest-to-account/passkey migration, wallet-less `/pay/[slug]` request links with dynamic OpenGraph PNGs, HTTP `402` agent API (`/api/402/topup`, `/api/402/orders/[id]`, `/agents`), and SSE live receipt with in-browser preimage tampering check.
- `23/23` automated tests passing (`packages/db`, `packages/fiber`, `packages/pricing`, `packages/providers`, `apps/worker`), plus clean `format:check`, `typecheck`, `lint` (`0` errors/warnings), and Next.js production `build`.

### What is mocked or incomplete

- **Fulfillment provider only (`MockProvider`):** `packages/providers/src/mock.ts` deterministically simulates telco/utility/eSIM/gift-card responses (`08011111111` success, `1111111111111` prepaid meter token, `201000000000` pending deadline capture, other valid numbers auto-refund) so all Fiber failure and settlement branches can be tested without live biller credentials.
- **Testnet asset & spot pricing:** Payments run in testnet `Fibt` quoted using mainnet CKB spot prices.
- **Post-hackathon features not yet wired live:** Live Nigerian aggregator adapter (VTpass / Paybeta / Reloadly), RUSD UDT channel pricing/settlement, live `sendKeysend` cashback/rebate payouts, recurring auto-top-ups, and multi-agent POS wholesale dashboards.

### Roadmap

- **0–3 months (Multi-Country Mainnet Launch):** The UI, localized routes, and quote engine already support `NG`, `GH`, `KE`, `GB`, `FR` across 6 currencies today—so post-hackathon we implement live `TopupProvider` adapters starting with **Reloadly** (covering multi-country airtime, data, gift cards, and select utilities across all 5 storefront markets), local Nigerian aggregators (**VTpass / Paybeta** for high-margin domestic airtime/discos/TV), and an eSIM wholesale API, deploy on Fiber mainnet CKB, and track real 30-day retention cohorts.
- **3–6 months (Stable Pricing & Retention):** Add RUSD UDT channel settlement to remove CKB volatility from multi-currency checkout and merchant float, enable margin-funded `sendKeysend` buyer cashback, and add recurring scheduled top-ups.
- **6–12 months (POS Agent & APAC/Regional Network):** Launch the wholesale POS agent tier (`docs/agent-network-design.md`) across Nigeria, Ghana, and Kenya, open B2B bulk staff data/utility APIs over HTTP `402`, and add Indonesia (_pulsa_ and _PLN_ via locally licensed partners / Digiflazz / Reloadly).

---

## 15. Security, regulation and key risks

> _What security, regulatory or other significant risks could affect your product? Note any relevant jurisdictions, safeguards or areas where you need expert advice._

### Security & money-safety safeguards built today

- **Trust boundary & network isolation:** `apps/web` runs solely on the `app` Docker network with the restricted `fibup_web` Postgres login—it cannot reach `fnn` RPC (`172.31.210.10:8227` / localhost only) and is schema-isolated from encrypted preimages (`@workspace/db/web` vs `@workspace/db/worker`).
- **Preimage encryption at rest:** 32-byte preimages are encrypted with AES-256-GCM (`APP_SECRET`) bound to `order.id` as Additional Authenticated Data (AAD), never sent to `new_invoice`, and wiped once `Paid` or `Cancelled`.
- **Hold-window, stale-quote, and idempotency invariants:** Unpaid quotes (`10m` TTL) are proactively cancelled; late incoming HTLCs are immediately cancelled without calling the provider; `request_id` (`Africa/Lagos`) prevents double-purchases across midnight retries; prepaid electricity never settles without a 20-digit meter token unless forced at `hold_deadline_at` (where unresolved submitted vends settle and reconcile from merchant float); and `MAX_SAFE_HOLD_MS` (`59m`) leaves a ~20-minute margin before release `fnn`'s `~161m` TLC cutoff.
- **Abuse & pricing caps:** Per-order (`₦200,000`), per-payer (`3`), per-recipient (`1`), and anonymous (`10`) open-hold caps prevent liquidity-lock griefing; the pricing worker halts fresh quotes if CoinGecko and Binance `CKBUSDT` diverge by `>5%`.
- **Honest custodial boundary:** Fibup never holds buyer private keys. However, Fibup is still a trusted merchant oracle for deciding `settle_invoice` vs. `cancel_invoice` based on the provider result—the buyer gets cryptographic proof of payment settlement (`ckb_hash(preimage) == payment_hash`), not trustless on-chain telco verification.

### Operational, market & regulatory risks

- **FX & CKB float exposure:** Accepting CKB while prefunding Naira or USD aggregator accounts creates treasury volatility risk between payment and rebalancing. Mitigated today by 10-minute quote locks and a 2% spread; structurally solved by adding RUSD UDT channels.
- **Inbound Fiber liquidity:** Receiving hold invoices requires funded remote channels (LSP inbound liquidity). The worker polls `list_channels` every 30s into `node_liquidity` so checkout can detect dry inbound capacity early.
- **Multi-jurisdiction regulatory landscape across all 5 live storefront markets (+ Phase 3 Indonesia):** Cross-border regulatory arbitrage between European sender corridors and African utility corridors has effectively closed, making compliance-by-design essential:
  - **Nigeria (`NG`):** Under the **Investments and Securities Act (ISA) 2025** (which repealed ISA 2007), virtual assets are formally recognized under SEC Nigeria's statutory authority, with exchanges graduating through SEC's **Accelerated Regulatory Incubation Program (ARIP)** (such as Quidax, Luno, and BC Access). Meanwhile, the **Central Bank of Nigeria (CBN)** oversees payment systems, IMTOs, and non-security digital payment tokens/stablecoins under strict KYC/AML/CFT banking guidelines.
  - **Ghana (`GH`):** Parliament passed the **Virtual Asset Service Providers Act, 2025 (Act 1154)** in December 2025. While virtual assets are not legal tender (the cedi remains sole legal tender), the Act creates dual oversight—the **Bank of Ghana** governs payment rails and stablecoin arrangements alongside **SEC Ghana** and the **Financial Intelligence Centre (FIC)** for AML/CFT and FATF Travel Rule enforcement.
  - **Kenya (`KE`):** The **Virtual Asset Service Providers (VASP) Act, 2025** (and 2026 Treasury Regulations) establishes dual licensing between the **Central Bank of Kenya (CBK)** for custodial wallets, stablecoins, and virtual-to-fiat gateways and the **Capital Markets Authority (CMA)** for exchanges and brokers.
  - **United Kingdom (`GB`) & France / EU (`FR`):** The **UK FCA** regulates cryptoasset firms and stablecoins via its formal authorization gateway under the _Financial Services and Markets Act 2000 (Cryptoassets) Regulations_. In France and the EU, **MiCA** (enforced locally by the **AMF** and **ACPR**, replacing legacy national PSAN registration) requires CASP authorization, strict customer due diligence, and Travel Rule data compliance.
  - **Indonesia (Phase 3 APAC expansion):** **Law No. 4/2023 (P2SK)** and **GR 49/2024** transferred crypto supervision from Bappebti to **OJK** on **January 10, 2025** (_POJK No. 27/2024_), while **Bank Indonesia (BI)** strictly prohibits crypto as domestic legal tender—requiring locally licensed IDR settlement/voucher partners.
  - **How Fibup reduces regulatory surface area:** Remaining non-custodial on buyer wallets, selling retail digital goods/vouchers through locally licensed fulfillment aggregators (Reloadly / VTpass / Paybeta) rather than operating an exchange or cash-out corridor, and enforcing per-order caps (`₦200,000` NGN-equivalent) plus tiered KYC/sanctions checks on higher-volume or API accounts.

### Where we need expert advice

1. **Multi-corridor VASP & merchant-of-record structuring:** Formal legal review across Nigeria (SEC ISA 2025 / CBN), Ghana (Act 1154 / BoG), Kenya (VASP Act 2025 / CBK), and UK/EU (FCA / MiCA) on operating a non-custodial digital-goods storefront settling via locally licensed utility aggregators without triggering money-transmitter or CASP custody licenses.
2. **Multi-currency treasury & FX rebalancing:** Best practices for automating CKB/RUSD rebalancing into multi-currency aggregator floats (`NGN`, `GHS`, `KES`, `GBP`, `EUR`, `USD`) with low FX slippage.
3. **Regional compliance for Phase 3 expansion:** Partner legal guidance (e.g., via BRI/MDI or local counsel) on compliant agent and _pulsa_/PLN aggregator integration in Indonesia before expanding beyond West/East Africa and Europe.
