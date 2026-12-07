# @workspace/providers

Airtime and data top-ups behind one `Provider` interface.

`MockProvider` is a **mock**. It does not call a telco or VTpass. Use it in unit tests and when the VTpass sandbox is down. `VtpassProvider` is the HTTP adapter. Neither class reads `process.env`. Pass keys into the constructor and do not log them.

This package does not import `@workspace/fiber` or `@workspace/pricing`. It does not open an HTTP webhook. A later webhook handler can reuse `mapVtpassResponse`, then must `requery` the same `requestId` before anyone settles a Fiber invoice.

The caller generates `requestId` once and passes that same id on every `purchase` retry and every `requery`. `purchase` does not mint a new id.

A timeout, a missing body, or an unclear status is `pending`. `failed` is only a definitive "will not deliver" answer: VTpass code `000` with transaction status `failed` or `reversed`.

Currently implements airtime and data; electricity and TV billers are planned next.

## Request ids

VTpass requires `request_id` to start with `YYYYMMDDHHmm` in Africa/Lagos (UTC+1), then 1–20 letters or digits.

```ts
createRequestId("abc", now) // e.g. 202612071830abc
isValidRequestId(id, now) // true only for that Lagos minute
```

The prefix comes from `Intl.DateTimeFormat` with `timeZone: "Africa/Lagos"`. It does not use `Date#getHours()` or `toISOString()`.

## MockProvider

This is a mock. Default outcomes match the VTpass sandbox scenario numbers after a small normalize: strip spaces and dashes; if the value is `234` or `+234` plus exactly 10 digits, rewrite it to `0` plus those 10 digits.

| Recipient        | `purchase` and default `requery`     |
| ---------------- | ------------------------------------ |
| `08011111111`    | `delivered`                          |
| `201000000000`   | `pending` (stays pending on requery) |
| `300000000000`   | `pending` (timeout)                  |
| `400000000000`   | `pending` (no response)              |
| `500000000000`   | `pending` (unexpected)               |
| any other number | `failed`                             |

`new MockProvider({ outcomes })` overrides that table. A value is one kind, or an array: `purchase` uses the first kind, each later `requery` of that `requestId` uses the next, and once the array is exhausted the last kind sticks. `requery` of an id this process never purchased returns `pending` (the same idea as VTpass `015`: do not invent success).

`purchase` throws if `amountNgn` is not a positive integer, or if `product` is `data` and `variationCode` is missing. Those are programmer errors, not a failed top-up.

`raw` is a stand-in object with `provider: "mock"`, the normalized recipient, and a `scenario` of `success`, `pending`, `timeout`, `no-response`, `unexpected`, `failed`, or `override`. `ref` is the caller's `requestId`.

## VtpassProvider

```ts
new VtpassProvider({
  apiKey,
  publicKey,
  secretKey,
  baseUrl, // optional
  fetch, // optional; tests inject this
})
```

The default `baseUrl` is `https://sandbox.vtpass.com/api`. Live `https://vtpass.com/api` is opt-in. There is no trailing slash. Unit tests do not call the sandbox, and live keys are not required to test: pass a fake `fetch`.

Auth, from the VTpass docs:

- POST (`/pay`, `/requery`): headers `api-key` and `secret-key`
- GET (not used yet): headers `api-key` and `public-key`
- `Content-Type: application/json` and `Accept: application/json` on POST

`/pay` body:

- airtime: `{ request_id, serviceID, amount, phone }`
- data: `{ request_id, serviceID, billersCode, variation_code, amount, phone }`

`billersCode` and `phone` are the recipient. Data requires `variation_code`. `/requery` is POST `{ request_id }` with the same secret-key auth. The constructor throws if `apiKey`, `publicKey`, or `secretKey` is missing or blank. The message does not include the key.

Service IDs were checked against the VTpass docs on 7 Dec 2026. No correction was needed. 9mobile is still `etisalat`.

| Product | Network            | `serviceID`     |
| ------- | ------------------ | --------------- |
| airtime | mtn                | `mtn`           |
| airtime | airtel             | `airtel`        |
| airtime | glo                | `glo`           |
| airtime | etisalat (9mobile) | `etisalat`      |
| data    | mtn                | `mtn-data`      |
| data    | airtel             | `airtel-data`   |
| data    | glo                | `glo-data`      |
| data    | etisalat (9mobile) | `etisalat-data` |

Docs: [MTN airtime](https://vtpass.com/documentation/mtn-airtime-vtu-api/), [9mobile airtime](https://vtpass.com/documentation/9mobile-airtime-vtu-api/), [MTN data](https://vtpass.com/documentation/mtn-data/), [GLO data](https://vtpass.com/documentation/glo-data-api/), [9mobile data](https://vtpass.com/documentation/9mobile-data-api/), [service IDs](https://vtpass.com/documentation/service-ids/), [response codes](https://vtpass.com/documentation/response-codes/), [authentication](https://vtpass.com/documentation/authentication/).

`glo-sme-data` is a different product and is not used.

Status mapping (`mapVtpassResponse`):

| VTpass `code` / status                                       | `kind`                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------- |
| `000` and `content.transactions.status` `delivered`          | `delivered`                                                         |
| `000` and `initiated` or `pending`                           | `pending`                                                           |
| `000` and `failed`                                           | `failed`                                                            |
| `000` and `reversed`                                         | `failed` (the body, including `status: "reversed"`, stays on `raw`) |
| `099`                                                        | `pending`                                                           |
| `015`                                                        | `pending`                                                           |
| missing code, unparseable JSON, unknown code, missing status | `pending`                                                           |

Unknown codes stay `pending` even when the VTpass docs call them hard failures (for example `016` or `091`).

Code `014` (request id already exists) is not a final result. `purchase` immediately `requery`s that same id and returns the requery result. It does this at most once, and it does not mint a new id. `requery` itself does not chain another automatic requery. A direct `mapVtpassResponse` of `014` (without that requery) is `pending`, so it cannot be mistaken for delivery.

The timeout is 10 seconds (`AbortSignal.timeout`). A timeout or other network failure returns `{ kind: "pending", ref: requestId, raw: { reason: "timeout" | "network", ... } }` and does not throw. HTTP statuses outside 2xx, including 500, are `pending` with `raw.reason: "http"`. Redirects are not followed, so the API keys are not forwarded. `ref` is `content.transactions.transactionId` when VTpass sends one, otherwise the `requestId`. `raw` is the parsed JSON, with any constructor key of 8 or more characters replaced by `[redacted]`.

`listVariations` is not implemented. The UI can load plans later.

## Tests

From the repo root:

```bash
bun test packages/providers
```

No sandbox keys and no network. The suite injects `fetch` and does not call `https://sandbox.vtpass.com`.
