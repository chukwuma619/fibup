"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  FingerprintIcon,
  KeyRoundIcon,
  LogOutIcon,
  MailIcon,
  SparklesIcon,
  UserIcon,
} from "lucide-react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth-client"
import type { ServerUser } from "@/lib/session"

export function AccountDialog({ user }: { user: ServerUser | null }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [fiberPubkey, setFiberPubkey] = useState(user?.fiberPubkey ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const isGuest = user === null || user.isAnonymous

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({
        email: email.trim(),
        type: "sign-in",
      })
      if (res.error) {
        setError(res.error.message ?? "Could not send verification code")
      } else {
        setOtpSent(true)
        setNotice("6-digit verification code sent to your email.")
      }
    } catch {
      setError("Failed to send verification code")
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: otp.trim(),
      })
      if (res.error) {
        setError(res.error.message ?? "Invalid verification code")
      } else {
        toast.add({
          type: "success",
          title: "Signed in to Fibup",
          description: "Your orders and saved contacts are now synced.",
        })
        setOtpSent(false)
        setOtp("")
        setOpen(false)
        router.refresh()
      }
    } catch {
      setError("Failed to verify code")
    } finally {
      setBusy(false)
    }
  }

  async function handlePasskeySignIn() {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await authClient.signIn.passkey()
      if (res.error) {
        setError(res.error.message ?? "Passkey sign-in failed")
      } else {
        toast.add({
          type: "success",
          title: "Signed in with Passkey",
        })
        setOpen(false)
        router.refresh()
      }
    } catch {
      setError("Passkey sign-in cancelled or unavailable")
    } finally {
      setBusy(false)
    }
  }

  async function handleRegisterPasskey() {
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await authClient.passkey.addPasskey({
        name: "Fibup Device Passkey",
      })
      if (res.error) {
        setError(res.error.message ?? "Could not register passkey")
      } else {
        setNotice("Passkey added for passwordless sign-in.")
        toast.add({
          type: "success",
          title: "Passkey registered",
          description: "You can now sign in instantly across sessions.",
        })
      }
    } catch {
      setError("Passkey registration failed")
    } finally {
      setBusy(false)
    }
  }

  async function handleSavePubkey(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fiberPubkey }),
      })
      const data = (await res.json()) as {
        fiberPubkey?: string | null
        error?: string
      }
      if (!res.ok) {
        setError(data.error ?? "Could not save Fiber pubkey")
      } else {
        setFiberPubkey(data.fiberPubkey ?? "")
        setNotice("Saved Fiber node pubkey for rewards.")
        router.refresh()
      }
    } catch {
      setError("Failed to update profile")
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    setBusy(true)
    try {
      await authClient.signOut()
      setOpen(false)
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant={isGuest ? "outline" : "secondary"}
            size="sm"
            className="fibup-press gap-1.5"
          />
        }
      >
        <UserIcon data-icon="inline-start" />
        <span className="max-w-32 truncate">
          {isGuest ? "Sign in" : user.email}
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>
              {isGuest ? "Sign in to Fibup" : "Fibup Account"}
            </DialogTitle>
            {!isGuest && <Badge variant="default">Verified</Badge>}
          </div>
          <DialogDescription>
            {isGuest
              ? "Checkout works instantly without an account. Sign in with Email or Passkey to sync your orders and saved contacts across devices."
              : `Signed in as ${user.email}. Your orders and saved contacts sync automatically.`}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {notice && (
          <Alert>
            <SparklesIcon />
            <AlertDescription>{notice}</AlertDescription>
          </Alert>
        )}

        {isGuest ? (
          <Tabs defaultValue="otp">
            <TabsList className="w-full">
              <TabsTrigger value="otp">
                <MailIcon data-icon="inline-start" />
                Email Code
              </TabsTrigger>
              <TabsTrigger value="passkey">
                <FingerprintIcon data-icon="inline-start" />
                Passkey
              </TabsTrigger>
            </TabsList>

            <TabsContent value="otp" className="pt-3">
              {!otpSent ? (
                <form onSubmit={handleSendOtp}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="fibup-otp-email">
                        Email address
                      </FieldLabel>
                      <Input
                        id="fibup-otp-email"
                        type="email"
                        required
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <FieldDescription>
                        We&apos;ll send a 6-digit login code. No password
                        needed.
                      </FieldDescription>
                    </Field>
                    <Button
                      type="submit"
                      disabled={busy}
                      className="fibup-press w-full"
                    >
                      {busy && <Spinner data-icon="inline-start" />}
                      Continue with Email
                    </Button>
                  </FieldGroup>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel>
                        Enter 6-digit code sent to {email}
                      </FieldLabel>
                      <InputOTP maxLength={6} value={otp} onChange={setOtp}>
                        <InputOTPGroup>
                          <InputOTPSlot index={0} />
                          <InputOTPSlot index={1} />
                          <InputOTPSlot index={2} />
                          <InputOTPSlot index={3} />
                          <InputOTPSlot index={4} />
                          <InputOTPSlot index={5} />
                        </InputOTPGroup>
                      </InputOTP>
                    </Field>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setOtpSent(false)
                          setOtp("")
                        }}
                      >
                        Back
                      </Button>
                      <Button
                        type="submit"
                        disabled={busy || otp.length !== 6}
                        className="fibup-press flex-1"
                      >
                        {busy && <Spinner data-icon="inline-start" />}
                        Verify &amp; Sign in
                      </Button>
                    </div>
                  </FieldGroup>
                </form>
              )}
            </TabsContent>

            <TabsContent value="passkey" className="pt-3">
              <div className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  Sign in with a Passkey you previously registered, or sign in
                  with Email first to bind a new Passkey to your account.
                </p>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={handlePasskeySignIn}
                  className="fibup-press w-full"
                >
                  {busy ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <FingerprintIcon data-icon="inline-start" />
                  )}
                  Sign in with Passkey
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-2xl border p-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium">Biometric Passkey</span>
                <span className="text-xs text-muted-foreground">
                  Instant sign-in without email codes
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={handleRegisterPasskey}
                className="fibup-press"
              >
                <KeyRoundIcon data-icon="inline-start" />
                Add Passkey
              </Button>
            </div>

            <form onSubmit={handleSavePubkey}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="fibup-pubkey">
                    Fiber Node Pubkey (optional)
                  </FieldLabel>
                  <Input
                    id="fibup-pubkey"
                    placeholder="02... or 03... (66 hex chars)"
                    className="font-mono text-xs"
                    value={fiberPubkey}
                    onChange={(e) => setFiberPubkey(e.target.value)}
                  />
                  <FieldDescription>
                    Optional node public key for instant Fiber rewards.
                  </FieldDescription>
                </Field>
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={busy}
                  className="fibup-press"
                >
                  Save Pubkey
                </Button>
              </FieldGroup>
            </form>

            <Separator />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={handleSignOut}
              className="justify-start text-muted-foreground"
            >
              <LogOutIcon data-icon="inline-start" />
              Sign out
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
