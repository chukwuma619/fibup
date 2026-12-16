# @workspace/pricing

Multi-currency CKB quote engine across `USD`, `NGN`, `GHS`, `KES`, `GBP`, and `EUR`. CoinGecko `nervos-network` prices in all 6 currencies are cross-checked against Binance `CKBUSDT`; a tick is rejected when the USD prices diverge by more than 5% or implied FX bounds fail sanity checks.

Because testnet CKB (`Fibt`) has no market price, quotes use the verified mainnet spot rates and carry `rateLabel = "mainnet"`. `lockMinorQuote` prices directly in integer minor units (kobo, pesewas, cents, pence) via `toMinorUnits` / `fromMinorUnits`, applies a 2% spread (`QUOTE_SPREAD = 0.02`), converts to shannons (rounded up) at the selected currency rate, computes `amountUsdCents` for the `$150` risk cap, and locks the quote for 10 minutes (`QUOTE_TTL_MS`).

`PRICE_CACHE_MS` (60 seconds) and `MAX_TICK_AGE_MS` (7 days) govern worker polling and stale-quote fallback. This package stores nothing and reads no environment variables; passing a CoinGecko Demo API key is optional.

```bash
bun test packages/pricing/test
```
