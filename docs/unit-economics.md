# Unit Economics & Product Mix

> **Hackathon status:** Fibup currently fulfills orders through `MockProvider` (`packages/providers/src/mock.ts`) over real testnet Fiber (`Fibt`) quotes. The commercial margins below reflect published Nigerian reseller terms and illustrative aggregator docs for post-hackathon mainnet launch.

## Commercial Model

- **Checkout spread:** Fibup adds a **2% spread** (`faceFee` in `apps/web/lib/markets.ts`, minimum `₦10` on NGN or `1` unit on GHS/KES/GBP/EUR/USD) on top of live mainnet CoinGecko CKB/fiat rates cross-checked against Binance `CKBUSDT`.
- **Provider / aggregator commission:** When connected to live aggregators (VTpass, Paybeta, Reloadly, Digiflazz), merchants earn an operator discount on airtime/data/gift cards or charge a service fee on utility bills.
- **Network routing fees:** On Fiber Network, routing fees (default maximum 0.5%) are paid by the **sender**, not deducted from the merchant's invoice amount.
- **Zero chargeback / manual-refund overhead:** Because hold invoices cancel automatically (`cancel_invoice`) on any failed vend, failed orders incur zero manual support or on-chain withdrawal fees.

## Sourced Commission Benchmarks (Published & Illustrative)

| Source                      | Product                 | Published / Illustrative Margin                     | Notes & Caveats                                   |
| --------------------------- | ----------------------- | --------------------------------------------------- | ------------------------------------------------- |
| **VTpass (Nigeria)**        | MTN airtime             | API `3.0%`, reseller `2.0%`, terminal agent `3.0%`  | Published Nigerian commission schedule            |
| **Paybeta (Nigeria)**       | MTN airtime             | API `2.5%`, reseller `2.25%`, agent `2.5%`          | Published; up to `4%` on select networks          |
| **Epaybillz / VTU Africa**  | Nigerian airtime        | API `~3.0%`, resellers `2.3%–2.5%`                  | Published price pages                             |
| **NivoltPay (Nigeria)**     | MTN airtime             | Agents `2.5%–3.5%` (+`0.5–1.0` pts at volume tiers) | Tiered wholesale agent structure                  |
| **OPay Agent Terms**        | Airtime & bills         | `3.0%–4.5%` airtime, `2.0%` utility bills           | Secondary industry report (`brands.ng`)           |
| **Reloadly (Docs example)** | Airtel Nigeria airtime  | International discount `3.0%`, local `1.0%`         | Illustrative API response; varies by operator     |
| **Reloadly (Docs example)** | Gift card product       | Discount `7.5%`, sender fee `1%`                    | Single-product example, not portfolio average     |
| **Reloadly (Blog example)** | Ikeja Electric Postpaid | Discount `0%`, transaction fee `₦1,184.62`          | Bills earn via merchant service fee, not discount |

## Worked Product-Mix Estimates

_(Illustrative unit estimates before infra, float cost of capital, and FX conversion spread.)_

| Scenario                         | Ticket Size        | Assumed Net Margin | Gross Profit / Order | Monthly Gross at 1,000 Orders/Day |
| -------------------------------- | ------------------ | ------------------ | -------------------- | --------------------------------- |
| **Airtime baseline**             | `$5` (`~₦7,500`)   | `~3%` combined     | `~$0.15`             | `~$4,500 / month`                 |
| **Utility bill + 2% fee**        | `$15` (`~₦22,500`) | `~2%` service fee  | `~$0.30`             | `~$9,000 / month`                 |
| **Gift card mix (docs example)** | `$25`              | `~7.5%` discount   | `~$1.88`             | `~$56,400 / month`                |

**Plain takeaway:** Standalone airtime is a thin-margin, high-frequency wedge (`~$0.15` per `$5` order). Venture-scale unit economics come from:

1. **Product mix:** Upselling higher-margin **gift cards** (`~7.5%` example) and **eSIMs** alongside daily airtime and electricity bills.
2. **Distribution via POS / neighborhood agents:** Moving from single retail checkouts to wholesale agent volume (see [`agent-network-design.md`](./agent-network-design.md)).
3. **Diaspora pay-for-me flow (`/pay/[slug]`):** Capturing higher international discount tiers while delivering earmarked value in seconds.
