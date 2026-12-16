# @workspace/pricing

Mainnet CKB/NGN quotes. CoinGecko `nervos-network` in USD and NGN is cross-checked against Binance `CKBUSDT`. A tick is rejected when those USD prices differ by more than 5%.

The naira rate on a quote is CoinGecko's CKB/NGN price. Testnet CKB has no market price, so `rateLabel` is always `mainnet`. The buyer pays the face amount plus a 2% fee, converted to shannons at that rate and rounded up. The quote locks for 10 minutes.

`PRICE_CACHE_MS` (60 seconds) and `MAX_TICK_AGE_MS` (7 days) are the worker's polling rules. This package does not store ticks and does not read the environment. Passing a CoinGecko Demo API key is optional; omit it to use CoinGecko's free public endpoint. Binance returns HTTP 451 from some US addresses, so the worker calls `fetchVerifiedTick` from the VPS.

```bash
bun test packages/pricing/test
```
