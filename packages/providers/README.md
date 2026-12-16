# @workspace/providers

Fibup's mock fulfillment provider (`MockProvider`) and canonical multi-country catalog across Nigeria (`NGN`), Ghana (`GHS`), Kenya (`KES`), the United Kingdom (`GBP`), and France (`EUR`), plus global `USD` eSIMs and gift cards. Later, Fibup can swap in regional aggregators such as VTpass or Reloadly behind the same `TopupProvider` interface.

`08011111111` (and country test phones ending in `11111111` / `08011111111`) delivers, `201000000000` stays pending, and any other valid phone fails and auto-refunds. `300000000000` times out, `400000000000` returns an empty body, and `500000000000` returns an unexpected payload; timeouts and empty responses are requeried using the same `Africa/Lagos` `YYYYMMDDHHmm` request ID. Face amounts accept up to 2 decimal places (`$7.50`, `£10.00`). Prepaid meters `1111111111111` (returns a 20-digit token), postpaid meters `1010101010101`, and smartcards `1212121212` verify and deliver.

```bash
bun test packages/providers/test
```
