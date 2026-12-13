# @workspace/providers

Fibup's mock fulfillment provider for local development and testnet demos. It returns mock airtime, data, eSIM install codes, gift-card vouchers, electricity tokens, and TV confirmations. Later, Fibup can partner with providers to fulfill these services for real.

`08011111111` is delivered, `201000000000` stays pending, and any other phone fails. `300000000000` times out, `400000000000` returns an empty body, and `500000000000` returns a body that is not a fulfillment response. Those three are errors. A timeout or a missing body is requeried before the top-up is treated as failed.

Request ids start with today's `Africa/Lagos` date in `YYYYMMDDHHmm` form. A delivered bill can include a `token`. Prepaid meters `1111111111111` and postpaid meters `1010101010101` verify and deliver. Smartcard `1212121212` verifies and delivers.

```bash
bun test packages/providers/test
```
