"use client"

import { useMemo, useState } from "react"
import { paymentHash, type FiberHashAlgorithm } from "@workspace/fiber/hash"
import { hexToBytes, isHash256 } from "@workspace/fiber/hex"
import {
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  SparklesIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"

export function PreimageVerifier({
  expectedPaymentHash,
  revealedPreimage,
  hashAlgorithm,
}: {
  expectedPaymentHash: string
  revealedPreimage: string
  hashAlgorithm: FiberHashAlgorithm
}) {
  const [override, setOverride] = useState<{
    base: string
    value: string
  } | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const candidate =
    override !== null && override.base === revealedPreimage
      ? override.value
      : revealedPreimage

  function setCandidate(next: string) {
    setOverride({ base: revealedPreimage, value: next })
  }

  const check = useMemo(() => {
    const clean = candidate.trim().toLowerCase()
    if (!isHash256(clean)) {
      return {
        validFormat: false as const,
        matches: false,
        computed: null as string | null,
      }
    }
    const computed = paymentHash(hexToBytes(clean), hashAlgorithm)
    return {
      validFormat: true as const,
      matches: computed === expectedPaymentHash.toLowerCase(),
      computed,
    }
  }, [candidate, expectedPaymentHash, hashAlgorithm])

  function handleTamper() {
    const clean = candidate.trim().toLowerCase()
    if (clean.length < 4) return
    const last = clean.slice(-1)
    const origLast = revealedPreimage.trim().toLowerCase().slice(-1)
    const nextChar =
      last !== "0" && origLast !== "0"
        ? "0"
        : last !== "1" && origLast !== "1"
          ? "1"
          : "2"
    setCandidate(`${clean.slice(0, -1)}${nextChar}`)
  }

  async function copyHex(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      toast.add({ type: "info", title: `${label} copied` })
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev))
      }, 1800)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <Card className="fibup-enter">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-heading text-base font-medium">
            {check.matches ? (
              <CheckCircle2Icon className="size-4 text-primary" />
            ) : (
              <ShieldAlertIcon className="size-4 text-destructive" />
            )}
            Cryptographic Receipt Verifier
          </h2>
          <Badge variant={check.matches ? "default" : "destructive"}>
            {check.matches ? `Verified (${hashAlgorithm})` : "Hash Mismatch"}
          </Badge>
        </div>
        <CardDescription>
          Computed locally in your browser using Fiber&apos;s{" "}
          <code className="font-mono">{hashAlgorithm}</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field>
          <div className="flex items-center justify-between gap-2">
            <FieldLabel htmlFor="preimage-input">Revealed Preimage</FieldLabel>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => copyHex("preimage", candidate, "Preimage")}
              className="rounded-full"
            >
              {copiedKey === "preimage" ? (
                <CheckIcon data-icon="inline-start" />
              ) : (
                <CopyIcon data-icon="inline-start" />
              )}
              Copy
            </Button>
          </div>
          <Input
            id="preimage-input"
            value={candidate}
            onChange={(e) => setCandidate(e.target.value)}
            className="h-10 rounded-xl font-mono text-xs"
            spellCheck={false}
          />
          <FieldDescription>
            Edit a character or click Tamper to prove settlement binding fails
            on any other preimage.
          </FieldDescription>
        </Field>

        <div className="grid gap-3 rounded-2xl border bg-muted/40 p-3.5 font-mono text-xs">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] tracking-wide text-muted-foreground uppercase">
                Invoice Payment Hash
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() =>
                  copyHex("hash", expectedPaymentHash, "Payment hash")
                }
                className="rounded-full"
              >
                {copiedKey === "hash" ? (
                  <CheckIcon data-icon="inline-start" />
                ) : (
                  <CopyIcon data-icon="inline-start" />
                )}
                {copiedKey === "hash" ? "Copied" : "Copy"}
              </Button>
            </div>
            <span className="break-all">{expectedPaymentHash}</span>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] tracking-wide text-muted-foreground uppercase">
              Computed {hashAlgorithm}(preimage)
            </span>
            <span className="break-all">
              {check.computed ?? "Invalid 32-byte 0x hex preimage"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleTamper}
            className="fibup-press rounded-full"
          >
            <SparklesIcon data-icon="inline-start" />
            Tamper 1 byte
          </Button>
          {candidate !== revealedPreimage && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCandidate(revealedPreimage)}
              className="fibup-press rounded-full"
            >
              <RotateCcwIcon data-icon="inline-start" />
              Restore revealed preimage
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
