"use client"

import { useMemo, useState } from "react"
import { paymentHash, type FiberHashAlgorithm } from "@workspace/fiber/hash"
import { hexToBytes, isHash256 } from "@workspace/fiber/hex"
import {
  CheckCircle2Icon,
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
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

export function PreimageVerifier({
  expectedPaymentHash,
  revealedPreimage,
  hashAlgorithm,
}: {
  expectedPaymentHash: string
  revealedPreimage: string
  hashAlgorithm: FiberHashAlgorithm
}) {
  const [candidate, setCandidate] = useState(revealedPreimage)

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
    const clean = revealedPreimage.trim().toLowerCase()
    if (clean.length < 4) return
    const flipped = clean.endsWith("0")
      ? `${clean.slice(0, -1)}1`
      : `${clean.slice(0, -1)}0`
    setCandidate(flipped)
  }

  return (
    <Card className="fibup-enter">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {check.matches ? (
              <CheckCircle2Icon className="size-4 text-primary" />
            ) : (
              <ShieldAlertIcon className="size-4 text-destructive" />
            )}
            Cryptographic Receipt Verifier
          </CardTitle>
          <Badge variant={check.matches ? "default" : "destructive"}>
            {check.matches ? `Verified (${hashAlgorithm})` : "Hash Mismatch"}
          </Badge>
        </div>
        <CardDescription>
          Computed locally in your browser using Fiber&apos;s{" "}
          <code className="font-mono">{hashAlgorithm}</code> (BLAKE2b-256 with{" "}
          <code className="font-mono">ckb-default-hash</code> personalization).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="preimage-input">Revealed Preimage</FieldLabel>
          <Input
            id="preimage-input"
            value={candidate}
            onChange={(e) => setCandidate(e.target.value)}
            className="font-mono text-xs"
            spellCheck={false}
          />
          <FieldDescription>
            Edit a character or click Tamper to prove settlement binding fails
            on any other preimage.
          </FieldDescription>
        </Field>

        <div className="grid gap-2 rounded-2xl bg-muted/60 p-3 font-mono text-xs">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] tracking-wide text-muted-foreground uppercase">
              Invoice Payment Hash
            </span>
            <span className="break-all">{expectedPaymentHash}</span>
          </div>
          <div className="flex flex-col gap-0.5">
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
            className="fibup-press"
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
              className="fibup-press"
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
