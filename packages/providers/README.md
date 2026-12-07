# @workspace/providers

Airtime and data purchases through VTpass, plus a `MockProvider` that replays the sandbox phones when VTpass is down.

`08011111111` is delivered, `201000000000` stays pending, and any other phone fails. `300000000000` times out, `400000000000` returns an empty body, and `500000000000` returns a body that is not a VTpass response. Those three are errors. VTpass says to requery a timeout or a missing body before treating the top-up as failed.

Request ids start with today's `Africa/Lagos` date in `YYYYMMDDHHmm` form. Pay and requery are POST requests and send `api-key` and `secret-key`. Code `014` means that request id was already used, so `purchase` requeries it once. Keys are constructor arguments. This package does not read the environment, and error text has those keys removed.

A delivered bill can include a `token`. Electricity and TV verification are not implemented yet.

```bash
bun test packages/providers/test
```
