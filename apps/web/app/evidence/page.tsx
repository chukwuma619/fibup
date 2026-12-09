import {
  freshPriceTick,
  getNodeLiquidity,
  latestPriceTick,
} from "@workspace/db/web"
import { FIBER_HASH_ALGORITHMS } from "@workspace/fiber/hash"
import { MAX_TICK_AGE_MS } from "@workspace/pricing"

import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { isDemoBuyerEnabled } from "@/lib/orders-api"
import { formatShannonsToCkb } from "@/lib/serialize"

export const dynamic = "force-dynamic"

const STATES = [
  {
    order: "creating_invoice",
    fiber: "null → Open",
    provider: "waiting",
    rule: "Worker generates 32-byte preimage, stores AES-256-GCM ciphertext with order.id AAD, calls new_invoice(payment_hash) without preimage.",
  },
  {
    order: "awaiting_payment",
    fiber: "Open → Received",
    provider: "waiting",
    rule: "Unpaid invoices cancel automatically at quote_expires_at (10m). Late HTLCs arriving after quote_expires_at refund cleanly.",
  },
  {
    order: "purchasing",
    fiber: "Received (Held)",
    provider: "purchasing / pending",
    rule: "Idempotent Africa/Lagos requestId. A timeout or empty fulfillment response triggers backoff requery. Scheduled holds wait until deliver_at.",
  },
  {
    order: "settling → delivered",
    fiber: "Received → Paid",
    provider: "delivered",
    rule: "Preimage decrypts & hashes cleanly with ckb_hash before settle_invoice; ciphertext wipes on Paid and revealedPreimage becomes verifiable proof.",
  },
  {
    order: "refunding → refunded",
    fiber: "Received → Cancelled",
    provider: "failed / pending timeout",
    rule: "Final requery at hold_deadline_at. An explicit failure, or a hold with no vend submitted, cancels the invoice. A submitted vend that is still unresolved is captured instead.",
  },
  {
    order: "reconciling",
    fiber: "Received → Paid",
    provider: "pending → delivered / failed",
    rule: "Unresolved vend settles the hold. The same request id is requeried afterward. A later failure stays paid and is a float make-good. Prepaid electricity stays pending until a meter token exists.",
  },
] as const

export default async function EvidencePage() {
  const now = new Date()
  const [freshTick, latestTick, liquidity] = await Promise.all([
    freshPriceTick(now),
    latestPriceTick(),
    getNodeLiquidity("CKB"),
  ])
  const tick = freshTick ?? latestTick
  const tickAgeSec =
    tick === null
      ? null
      : Math.max(
          0,
          Math.round((now.getTime() - tick.fetchedAt.getTime()) / 1000)
        )

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-2">
        <Badge variant="secondary" className="w-fit">
          Audit &amp; System Evidence
        </Badge>
        <h1 className="text-2xl font-semibold tracking-tight">
          Fibup Architecture, Cryptography &amp; Live Telemetry
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Verification evidence pack for the Nervos Community Catalyst
          &ldquo;Show Me the Use Case&rdquo; Fiber Network hackathon.
        </p>
      </div>

      {/* Live Diagnostics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card size="sm">
          <CardHeader>
            <CardDescription>Price Oracle Cross-Check</CardDescription>
            <CardTitle className="tabular-nums">
              {tick ? `₦${tick.coingeckoNgn.toFixed(4)} / CKB` : "No tick yet"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {tick
              ? `Binance implied: ₦${tick.impliedBinanceNgn.toFixed(4)} · age ${tickAgeSec}s (max ${MAX_TICK_AGE_MS / 1000}s)`
              : "Start apps/worker to poll CoinGecko & Binance."}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Fiber Inbound Liquidity</CardDescription>
            <CardTitle className="tabular-nums">
              {liquidity
                ? `${formatShannonsToCkb(liquidity.maxInboundShannons)} CKB`
                : "Unavailable"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {liquidity
              ? `${liquidity.readyChannels} ready channel(s) · total inbound ${formatShannonsToCkb(liquidity.totalInboundShannons)} CKB`
              : "Waiting for worker channel poll."}
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Invoice Hash Default</CardDescription>
            <CardTitle className="font-mono text-base">
              {FIBER_HASH_ALGORITHMS[0]}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            BLAKE2b-256 with personalization{" "}
            <code className="font-mono">ckb-default-hash</code> (matches Fiber
            v0.10.1 <code className="font-mono">HashAlgorithm::CkbHash</code>).
          </CardContent>
        </Card>

        <Card size="sm">
          <CardHeader>
            <CardDescription>Fulfillment</CardDescription>
            <CardTitle>Simulated</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Mock for now: airtime, data, eSIMs, gift cards, electricity, and TV
            are dummy deliveries. Fiber invoices use real testnet{" "}
            <code className="font-mono">Fibt</code>. Later, Fibup can partner
            with providers to fulfill these services. Demo buyer wallet:{" "}
            {isDemoBuyerEnabled() ? "enabled" : "disabled"}.
          </CardContent>
        </Card>
      </div>

      {/* State Machine Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Money-Safety State Machine
          </CardTitle>
          <CardDescription>
            Every hold invoice transition enforces preimage confidentiality and
            atomic cancel-on-failure before Fiber&apos;s ~161-minute TLC expiry
            cutoff.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order Status</TableHead>
                <TableHead>Fiber HTLC</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Invariant</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {STATES.map((row) => (
                <TableRow key={row.order}>
                  <TableCell className="font-mono text-xs font-medium">
                    {row.order}
                  </TableCell>
                  <TableCell className="text-xs">{row.fiber}</TableCell>
                  <TableCell className="text-xs">{row.provider}</TableCell>
                  <TableCell className="text-xs whitespace-normal text-muted-foreground">
                    {row.rule}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Trust Boundary + Sandbox Disclosure */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Strict Trust Boundary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <p>
              • <strong className="text-foreground">Isolated Networks:</strong>{" "}
              <code className="font-mono">apps/web</code> attaches only to the{" "}
              <code className="font-mono">app</code> network and imports only{" "}
              <code className="font-mono">@workspace/db/web</code>. It never
              sees preimages, never accesses{" "}
              <code className="font-mono">APP_SECRET</code>, and has no route to{" "}
              <code className="font-mono">fnn:8227</code>.
            </p>
            <p>
              •{" "}
              <strong className="text-foreground">Encrypted Preimages:</strong>{" "}
              <code className="font-mono">apps/worker</code> encrypts each
              32-byte preimage using AES-256-GCM bound with the order UUID as
              AAD and drops the ciphertext once settled or refunded.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              What Is Sandboxed vs Real
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
            <p>
              •{" "}
              <strong className="text-foreground">Real Fiber Protocol:</strong>{" "}
              Real <code className="font-mono">new_invoice</code> (hold
              invoice), <code className="font-mono">settle_invoice</code>,{" "}
              <code className="font-mono">cancel_invoice</code>,{" "}
              <code className="font-mono">list_channels</code>, and{" "}
              <code className="font-mono">send_payment dry_run</code> on Fiber
              Testnet <code className="font-mono">Fibt</code>.
            </p>
            <p>
              •{" "}
              <strong className="text-foreground">
                Simulated fulfillment:
              </strong>{" "}
              For now, airtime, data, eSIM install codes, gift-card vouchers,
              electricity meters (
              <code className="font-mono">1111111111111</code>), and smartcards
              (<code className="font-mono">1212121212</code>) are mock
              deliveries from Fibup&apos;s own provider. Later, Fibup can
              partner with providers to fulfill these services for real.
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
