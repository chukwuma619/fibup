# Buyer & Tester Guide (Fiber Testnet)

Fibup runs live at **[https://fibup.backr.site](https://fibup.backr.site)** using real **Fiber Network testnet (`Fibt`)** hold invoices (`fnn 0.10.1`) and deterministic `MockProvider` fulfillment.

Because hold invoices route over Fiber payment channels, you need a funded Fiber testnet wallet with an open channel to **Studio LSP** (Fibup's inbound liquidity provider) or one of the official Fiber testnet public relay nodes.

---

## Testnet Peer Directory

| Peer                         | Pubkey                                                               | Multiaddr                                                                                |
| :--------------------------- | :------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| **Studio LSP (Recommended)** | `0323292c86026e71a3a70d2b1ca5a43dee8f1d6bc3deb990c78799eafa2f71fe1e` | `/ip4/89.167.51.39/tcp/8228/p2p/QmbR399QwPLJTfW8QE3LukD1f5aHZENqw6CkaT2AYhZZZS`          |
| **Public node1**             | `02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71` | `/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo` |
| **Public node2**             | `0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc` | `/dns4/bracer.fiber.channel/tcp/8119/p2p/QmbKyzq9qUmymW2Gi8Zq7kKVpPiNA1XUJ6uMvsUC4F3p89` |

---

## Option A — Pay with Fiber Studio (Recommended Wallet)

**[Fiber Studio](https://getfiberstudio.com)** is the recommended Fiber wallet for testing Fibup:

1. **Install & switch to Testnet:** Download [Fiber Studio](https://getfiberstudio.com) and switch your node network to **Testnet**. Fiber Studio connects to **Studio LSP** automatically on startup.
2. **Fund your wallet:** Copy your testnet CKB address and claim free testnet CKB from the **[Nervos Pudge Faucet](https://faucet.nervos.org)**.
3. **Open a CKB channel:** Open a funded testnet CKB channel to **Studio LSP** (at least **100 CKB** funding; Studio LSP locks `1,000 CKB` on its side) or select **Public node1 / Public node2**. Wait until the channel reaches `CHANNEL_READY`.
4. **Checkout & pay:** Create an order on [https://fibup.backr.site](https://fibup.backr.site), scan or copy the hold invoice into Fiber Studio, and send payment. While delivery runs, the payment appears **Inflight** until Fibup either settles it on confirmation or cancels it for an automatic refund.

---

## Option B — Pay with Your Own `fnn` Node (`fnn-cli`)

If you run the standalone Fiber reference node (`fnn`):

1. **Fund your `fnn` testnet key** from the **[Nervos Pudge Faucet](https://faucet.nervos.org)**.
2. **Connect to Studio LSP (recommended)** or one of the public relays above:

```bash
fnn-cli peer connect_peer \
  --address /ip4/89.167.51.39/tcp/8228/p2p/QmbR399QwPLJTfW8QE3LukD1f5aHZENqw6CkaT2AYhZZZS \
  --save true
```

Or via JSON-RPC:

```bash
curl -s http://127.0.0.1:8227 \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"connect_peer","params":[{"address":"/ip4/89.167.51.39/tcp/8228/p2p/QmbR399QwPLJTfW8QE3LukD1f5aHZENqw6CkaT2AYhZZZS","save":true}]}'
```

_(Alternatively, dial **Public node1** `/dns4/bottle.fiber.channel/tcp/8119/p2p/QmXen3eUHhywmutEzydCsW4hXBoeVmdET2FJvMX69XJ1Eo` or **Public node2** `/dns4/bracer.fiber.channel/tcp/8119/p2p/QmbKyzq9qUmymW2Gi8Zq7kKVpPiNA1XUJ6uMvsUC4F3p89`.)_

3. **Open a funded CKB channel** (`>= 100 CKB` / `10000000000` shannons; when opening to Studio LSP, Studio LSP accepts it and locks `1,000 CKB` on its side) and confirm it reaches `CHANNEL_READY`:

```bash
fnn-cli channel open_channel \
  --peer_id 0323292c86026e71a3a70d2b1ca5a43dee8f1d6bc3deb990c78799eafa2f71fe1e \
  --funding_amount 20000000000
fnn-cli channel list_channels
```

4. **Preview route fees and pay any Fibup hold invoice:**

```bash
fnn-cli payment send_payment --invoice <FIBER_INVOICE> --dry_run
fnn-cli payment send_payment --invoice <FIBER_INVOICE>
```

---

## Deterministic `MockProvider` Test Flows

Use these test inputs on [https://fibup.backr.site](https://fibup.backr.site) to verify both settlement and automatic hold-invoice cancellation:

| Flow to Test                             | Product                                    | Test Recipient Input                                            | Expected Result                                                                                                              |
| :--------------------------------------- | :----------------------------------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| **Prepaid electricity + preimage proof** | Electricity (`IKEDC`, `ECG`, `KPLC`, etc.) | `1111111111111`                                                 | Delivers 20-digit meter token → `settle_invoice` → verify `ckb_hash(preimage) == payment_hash` and click **`Tamper 1 byte`** |
| **Airtime / data settlement**            | Mobile Airtime or Data                     | `08011111111`                                                   | Delivers immediately → `settle_invoice` (`Paid`)                                                                             |
| **Auto-refund on failure**               | Mobile Airtime or Electricity              | Any other valid phone (e.g. `08099999999`) or non-fixture meter | Upstream fails → `cancel_invoice` → held funds auto-refund to your wallet                                                    |
| **Hold-deadline reconciliation**         | Mobile Airtime                             | `201000000000`                                                  | Stays pending past hold deadline → settles into `reconciling` and requeries same `request_id`                                |
| **Cable TV settlement**                  | Cable TV (`DStv`, `GOtv`, `Sky`, `Canal+`) | `1212121212`                                                    | Delivers subscription confirmation code → `settle_invoice`                                                                   |
| **Travel eSIM & Gift Cards**             | Travel eSIM / Gift Card                    | Any valid email                                                 | Delivers mock eSIM activation QR/code or gift voucher → `settle_invoice`                                                     |

---

## Bonus Flows

- **Wallet-less Family Request Links (`/pay`):** Create a shareable payment link at [https://fibup.backr.site/pay](https://fibup.backr.site/pay) without connecting a wallet, then open it in an incognito tab to pay from a Fiber wallet.
- **HTTP `402` Agent API (`/agents`):** Inspect live `402 Payment Required` quotes at [https://fibup.backr.site/agents](https://fibup.backr.site/agents) or run the CLI demo from this repo:

```bash
FIBUP_WEB_URL=https://fibup.backr.site bun run agent-402
```
