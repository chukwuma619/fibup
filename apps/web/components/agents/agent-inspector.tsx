"use client"

import { useState, useSyncExternalStore } from "react"
import Link from "next/link"
import {
  BotIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  PlayIcon,
  TerminalIcon,
} from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { CURRENCY_CODES, type CurrencyCode } from "@/lib/markets"

type ChallengeResponse = {
  status: number
  wwwAuthenticate: string | null
  body: Record<string, unknown>
}

const PRODUCT_DEFAULTS = {
  airtime: {
    label: "Airtime",
    network: "mtn",
    recipient: "08011111111",
    amount: "500",
    variationCode: "",
  },
  data: {
    label: "Data",
    network: "mtn",
    recipient: "08011111111",
    amount: "1000",
    variationCode: "mtn-20hrs-1000",
  },
  electricity: {
    label: "Electricity",
    network: "ikeja-electric",
    recipient: "1111111111111",
    amount: "2000",
    variationCode: "prepaid",
  },
  tv: {
    label: "Cable TV",
    network: "dstv",
    recipient: "1212121212",
    amount: "5100",
    variationCode: "dstv-yanga",
  },
  esim: {
    label: "eSIM",
    network: "global-esim",
    recipient: "agent@example.com",
    amount: "7",
    variationCode: "gl-1gb-7d",
  },
  "gift-card": {
    label: "Gift Card",
    network: "amazon",
    recipient: "agent@example.com",
    amount: "10",
    variationCode: "usd-10",
  },
} as const

type InspectorProduct = keyof typeof PRODUCT_DEFAULTS

export function AgentInspector() {
  const { dict, href } = useLocale()
  const [product, setProduct] = useState<InspectorProduct>("airtime")
  const [network, setNetwork] = useState("mtn")
  const [recipient, setRecipient] = useState("08011111111")
  const [variationCode, setVariationCode] = useState("")
  const [currency, setCurrency] = useState<CurrencyCode>("NGN")
  const [amount, setAmount] = useState("500")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  function switchProduct(next: InspectorProduct) {
    const preset = PRODUCT_DEFAULTS[next]
    setProduct(next)
    setNetwork(preset.network)
    setRecipient(preset.recipient)
    setVariationCode(preset.variationCode)
    setAmount(preset.amount)
    setCurrency(next === "esim" || next === "gift-card" ? "USD" : "NGN")
  }

  async function fireChallenge(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/402/topup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product,
          network,
          recipient,
          variationCode: variationCode.trim() || undefined,
          amount: Number(amount),
          currency,
        }),
      })
      const body = (await res.json()) as Record<string, unknown>
      setChallenge({
        status: res.status,
        wwwAuthenticate: res.headers.get("www-authenticate"),
        body,
      })
      if (res.status !== 402) {
        setError(String(body.error ?? `Unexpected status ${res.status}`))
      }
    } catch {
      setError("Failed to call /api/402/topup")
    } finally {
      setBusy(false)
    }
  }

  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "http://localhost:3000"
  )
  const parsedAmount = Number(amount)
  const payloadPreview = JSON.stringify({
    product,
    network,
    recipient,
    ...(variationCode.trim() ? { variationCode: variationCode.trim() } : {}),
    amount:
      Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0,
    currency,
  })
  const curlCommand = `curl -i -s -X POST ${origin}/api/402/topup \\
  -H "content-type: application/json" \\
  -d '${payloadPreview}'`

  async function copyValue(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 1800)
    } catch {
      toast.add({
        type: "error",
        title: "Clipboard unavailable",
      })
    }
  }

  const receiptUrl =
    challenge && typeof challenge.body.receiptUrl === "string"
      ? challenge.body.receiptUrl
      : null

  const orderHref =
    receiptUrl && receiptUrl.startsWith("/") ? href(receiptUrl) : receiptUrl

  const productItems = Object.entries(PRODUCT_DEFAULTS).map(([id, def]) => ({
    value: id,
    label: def.label,
  }))
  const currencyItems = CURRENCY_CODES.map((code) => ({
    value: code,
    label: code,
  }))

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2">
        <Badge variant="secondary" className="w-fit rounded-full">
          <BotIcon data-icon="inline-start" />
          HTTP 402 · Payment Required
        </Badge>
        <h1 className="text-3xl font-bold tracking-tight">
          {dict.agentProtocolTitle}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          AI agents call <code className="font-mono">POST /api/402/topup</code>{" "}
          without an account or API key. Fibup responds with HTTP{" "}
          <code className="font-mono">402 Payment Required</code>, a{" "}
          <code className="font-mono">WWW-Authenticate: Fiber ...</code> header,
          a hold invoice, and a bearer poll URL returning{" "}
          <code className="font-mono">200 OK</code> with cryptographic preimage
          proof once delivered (or <code className="font-mono">409</code> on
          automatic refund).
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Send Test 402 Request</CardTitle>
              <Badge variant="outline" className="font-mono text-[11px]">
                POST /api/402/topup
              </Badge>
            </div>
            <CardDescription>
              Creates a real hold-invoice challenge in Postgres and waits for
              the worker to mint the Fiber invoice.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <form onSubmit={fireChallenge} className="flex flex-col gap-4">
              <FieldGroup className="gap-4">
                <div
                  className={
                    product !== "airtime"
                      ? "grid gap-3 sm:grid-cols-2"
                      : "grid gap-3"
                  }
                >
                  <Field>
                    <FieldLabel id="agent-product-label">Product</FieldLabel>
                    <Select
                      items={productItems}
                      value={product}
                      onValueChange={(v) => {
                        if (v && v in PRODUCT_DEFAULTS) {
                          switchProduct(v as InspectorProduct)
                        }
                      }}
                    >
                      <SelectTrigger
                        aria-labelledby="agent-product-label"
                        className="h-10 w-full rounded-xl"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {productItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel id="agent-currency-label">Currency</FieldLabel>
                    <Select
                      items={currencyItems}
                      value={currency}
                      onValueChange={(v) => {
                        if (v) setCurrency(v as CurrencyCode)
                      }}
                    >
                      <SelectTrigger
                        aria-labelledby="agent-currency-label"
                        className="h-10 w-full rounded-xl"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {currencyItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="agent-network">
                    Operator / Network
                  </FieldLabel>
                  <Input
                    id="agent-network"
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    className="h-10 rounded-xl font-mono"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="agent-recipient">Recipient</FieldLabel>
                  <Input
                    id="agent-recipient"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="h-10 rounded-xl font-mono"
                  />
                </Field>
                <div
                  className={
                    product !== "airtime"
                      ? "grid gap-3 sm:grid-cols-2"
                      : "grid gap-3"
                  }
                >
                  <Field>
                    <FieldLabel htmlFor="agent-amount">
                      Amount ({currency})
                    </FieldLabel>
                    <Input
                      id="agent-amount"
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="h-10 rounded-xl font-mono tabular-nums"
                    />
                  </Field>
                  {product !== "airtime" && (
                    <Field>
                      <FieldLabel htmlFor="agent-variation">
                        Variation code
                      </FieldLabel>
                      <Input
                        id="agent-variation"
                        value={variationCode}
                        onChange={(e) => setVariationCode(e.target.value)}
                        className="h-10 rounded-xl font-mono"
                      />
                    </Field>
                  )}
                </div>
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={busy}
                className="fibup-press h-11 rounded-full"
              >
                {busy ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <PlayIcon data-icon="inline-start" />
                )}
                {dict.trigger402}
              </Button>
            </form>

            <div className="flex flex-col gap-2 rounded-2xl border bg-muted/40 p-3.5">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5">
                  <TerminalIcon className="size-3.5" />
                  1-Command CLI Demo
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => copyValue("curl", curlCommand)}
                  className="rounded-full"
                >
                  {copiedKey === "curl" ? (
                    <CheckIcon data-icon="inline-start" />
                  ) : (
                    <CopyIcon data-icon="inline-start" />
                  )}
                  Copy curl
                </Button>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap text-muted-foreground">
                {`bun run agent-402\n\n${curlCommand}`}
              </pre>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base">Wire Response</CardTitle>
              {challenge && (
                <Badge
                  variant={challenge.status === 402 ? "default" : "destructive"}
                >
                  HTTP {challenge.status}
                </Badge>
              )}
            </div>
            <CardDescription>
              Inspect the Fiber challenge headers and payload returned to
              autonomous agents.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {challenge === null ? (
              <div className="rounded-2xl border border-dashed bg-muted/20 p-6 text-sm text-muted-foreground">
                Trigger a 402 request to inspect the live response.
              </div>
            ) : (
              <>
                {challenge.wwwAuthenticate && (
                  <div className="rounded-2xl border bg-muted/45 p-3.5 font-mono text-xs break-all">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground uppercase">
                      <span>WWW-Authenticate</span>
                      <button
                        type="button"
                        onClick={() =>
                          copyValue("auth", challenge.wwwAuthenticate!)
                        }
                        className="transition-colors hover:text-foreground"
                      >
                        {copiedKey === "auth" ? "Copied" : "Copy"}
                      </button>
                    </div>
                    {challenge.wwwAuthenticate}
                  </div>
                )}
                <div className="relative rounded-2xl border bg-muted/45 p-3.5">
                  <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-muted-foreground uppercase">
                    <span>JSON Payload</span>
                    <button
                      type="button"
                      onClick={() =>
                        copyValue(
                          "json",
                          JSON.stringify(challenge.body, null, 2)
                        )
                      }
                      className="transition-colors hover:text-foreground"
                    >
                      {copiedKey === "json" ? "Copied" : "Copy JSON"}
                    </button>
                  </div>
                  <pre className="max-h-96 overflow-auto font-mono text-xs">
                    {JSON.stringify(challenge.body, null, 2)}
                  </pre>
                </div>
                {orderHref && (
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      render={<Link href={orderHref} />}
                      nativeButton={false}
                      className="fibup-press rounded-full"
                    >
                      <ExternalLinkIcon data-icon="inline-start" />
                      Open Live Order &amp; Pay Invoice
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
