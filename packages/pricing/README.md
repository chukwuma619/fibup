# @workspace/pricing

Locks a CKB quote for a whole-naira amount. Testnet CKB has no market price, so every quote uses the mainnet CKB price and sets `quotedAtMainnetPrice: true`.

The amount is CoinGecko's direct NGN rate for `nervos-network`, checked against Binance `CKBUSDT`. Implied NGN is `CKBUSDT × (coingecko.ngn / coingecko.usd)`. The quote is rejected when those two NGN rates differ by more than 5% of the CoinGecko rate. A 2% spread is applied and the result is rounded up to shannons. The quote expires 10 minutes after it is issued.

- CoinGecko: `https://api.coingecko.com/api/v3/simple/price?ids=nervos-network&vs_currencies=usd,ngn`
- Binance: `https://api.binance.com/api/v3/ticker/price?symbol=CKBUSDT`

Successful fetches are cached for 60 seconds. A failed refetch is `PricingUnavailable`; a tick older than 60 seconds is not reused. A price older than 5 minutes is never quoted.

```bash
bun test packages/pricing
```

`defaultFeeNgn` is 1% of the amount, floored to a whole naira, for a later UI. `quoteCkb` does not add that fee unless the caller passes `feeNgn`.
