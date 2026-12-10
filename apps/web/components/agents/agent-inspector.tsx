"use client"

import { useState } from "react"
import Link from "next/link"
import {
  BotIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  PlayIcon,
  TerminalIcon,
} from "lucide-react"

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
import { Spinner } from "@/components/ui/spinner"

type ChallengeResponse = {
  status: number
  wwwAuthenticate: string | null
  body: Record<string, unknown>
}

export function AgentInspector() {
  const [recipient, setRecipient] = useState("08011111111")
  const [network, setNetwork] = useState("mtn")
  const [amountNgn, setAmountNgn] = useState("500")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null)
  const [copied, setCopied] = useState(false)

  async function fireChallenge(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/402/topup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          product: "airtime",
          network,
          recipient,
          amount: Number(amountNgn),
          currency: "NGN",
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

  const curlCommand = `curl -i -s -X POST http://localhost:3000/api/402/topup \\
  -H "content-type: application/json" \\
  -d '{"product":"airtime","network":"${network}","recipient":"${recipient}","amount":${Number(amountNgn) || 500},"currency":"NGN"}'`

  async function copyCurl() {
    await navigator.clipboard.writeText(curlCommand)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const receiptUrl =
    challenge && typeof challenge.body.receiptUrl === "string"
      ? challenge.body.receiptUrl
      : null

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-2">
        <Badge variant="secondary" className="w-fit">
          <BotIcon data-icon="inline-start" />
          HTTP 402 · Payment Required
        </Badge>
        <h1 className="text-2xl font-semibold tracking-tight">
          Agent-Native 402 Payment Protocol
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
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
            <CardTitle className="text-base">Send Test 402 Request</CardTitle>
            <CardDescription>
              Creates a real hold-invoice challenge in Postgres and waits for
              the worker to mint the Fiber invoice.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <form onSubmit={fireChallenge} className="flex flex-col gap-4">
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="agent-network">Telco network</FieldLabel>
                  <Input
                    id="agent-network"
                    value={network}
                    onChange={(e) => setNetwork(e.target.value)}
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="agent-recipient">Recipient</FieldLabel>
                  <Input
                    id="agent-recipient"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    className="font-mono"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="agent-amount">Amount (NGN)</FieldLabel>
                  <Input
                    id="agent-amount"
                    type="number"
                    value={amountNgn}
                    onChange={(e) => setAmountNgn(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </Field>
              </FieldGroup>

              {error && (
                <Alert variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Button type="submit" disabled={busy} className="fibup-press">
                {busy ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <PlayIcon data-icon="inline-start" />
                )}
                POST /api/402/topup
              </Button>
            </form>

            <div className="flex flex-col gap-2 rounded-2xl border bg-muted/40 p-3">
              <div className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-1.5">
                  <TerminalIcon className="size-3.5" />
                  1-Command CLI Demo
                </span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={copyCurl}
                >
                  {copied ? (
                    <CheckIcon data-icon="inline-start" />
                  ) : (
                    <CopyIcon data-icon="inline-start" />
                  )}
                  Copy curl
                </Button>
              </div>
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-muted-foreground">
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
              <p className="text-sm text-muted-foreground">
                Trigger the 402 request on the left to inspect the live
                response.
              </p>
            ) : (
              <>
                {challenge.wwwAuthenticate && (
                  <div className="rounded-2xl bg-muted/60 p-3 font-mono text-xs break-all">
                    <div className="mb-1 text-[11px] text-muted-foreground uppercase">
                      WWW-Authenticate
                    </div>
                    {challenge.wwwAuthenticate}
                  </div>
                )}
                <pre className="max-h-96 overflow-auto rounded-2xl bg-muted/60 p-3 font-mono text-xs">
                  {JSON.stringify(challenge.body, null, 2)}
                </pre>
                {receiptUrl && (
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      render={<Link href={receiptUrl} />}
                      nativeButton={false}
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
