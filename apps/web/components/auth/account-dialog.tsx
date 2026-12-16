"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  FingerprintIcon,
  KeyRoundIcon,
  LogOutIcon,
  SparklesIcon,
  TerminalIcon,
  UserIcon,
} from "lucide-react"

import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useLocale } from "@/components/locale-provider"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth-client"
import type { ServerUser } from "@/lib/session"
import { cn } from "@/lib/utils"

export function AccountDialog({ user }: { user: ServerUser | null }) {
  const router = useRouter()
  const { enabled: devMode, toggle: toggleDevMode } = useDeveloperMode()
  const { dict } = useLocale()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fiberPubkey, setFiberPubkey] = useState(user?.fiberPubkey ?? "")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const isGuest = user === null || user.isAnonymous === true

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setError(null)
      setNotice(null)
      setFiberPubkey(user?.fiberPubkey ?? "")
    }
    setOpen(nextOpen)
  }

  function finish(title: string, description?: string) {
    toast.add({
      type: "success",
      title,
      description,
    })
    setOpen(false)
    setPassword("")
    router.refresh()
  }

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const { error: signInError } = await authClient.signIn.email({
        email: email.trim(),
        password,
      })
      if (signInError) {
        setError(signInError.message ?? "Could not sign in")
        return
      }
      finish(
        "Signed in to Fibup",
        "Your orders and saved contacts are now synced."
      )
    } catch {
      setError("Could not sign in")
    } finally {
      setBusy(false)
    }
  }

  async function handleEmailSignUp(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    try {
      const { error: signUpError } = await authClient.signUp.email({
        name: name.trim(),
        email: email.trim(),
        password,
      })
      if (signUpError) {
        setError(signUpError.message ?? "Could not create account")
        return
      }
      finish(
        "Account created",
        "Your orders and saved contacts are now synced."
      )
    } catch {
      setError("Could not create account")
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
      if (res?.error) {
        setError(res.error.message ?? "Passkey sign-in failed")
      } else {
        finish("Signed in with Passkey")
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
      if (res?.error) {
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
      const cleaned = fiberPubkey.trim().toLowerCase()
      const { error: updateError } = await authClient.updateUser({
        fiberPubkey: cleaned,
      })
      if (updateError) {
        setError(updateError.message ?? "Could not save Fiber pubkey")
        return
      }
      setFiberPubkey(cleaned)
      setNotice("Saved Fiber node pubkey on your profile.")
      router.refresh()
    } catch {
      setError("Failed to update profile")
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    setError(null)
    setBusy(true)
    try {
      const res = await authClient.signOut()
      if (res?.error) {
        setError(res.error.message ?? "Could not sign out")
        return
      }
      setOpen(false)
      router.refresh()
    } catch {
      setError("Could not sign out")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant={isGuest ? "ghost" : "secondary"}
            size="sm"
            className="fibup-press gap-1.5 rounded-full px-3"
          />
        }
      >
        <UserIcon data-icon="inline-start" />
        <span className="max-w-28 truncate text-xs">
          {isGuest ? dict.signIn : user.email}
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isGuest ? dict.signIn : dict.accountTitle}</DialogTitle>
          <DialogDescription>
            {isGuest
              ? "Checkout works as a guest. Sign in to keep orders and saved contacts on your account."
              : `Signed in as ${user.email}. Your orders and saved contacts stay with this account.`}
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
          <Tabs
            defaultValue="sign-in"
            onValueChange={() => {
              setError(null)
              setNotice(null)
            }}
          >
            <TabsList className="w-full rounded-full">
              <TabsTrigger value="sign-in" className="rounded-full">
                {dict.signIn}
              </TabsTrigger>
              <TabsTrigger value="sign-up" className="rounded-full">
                {dict.signUp}
              </TabsTrigger>
              <TabsTrigger value="passkey" className="rounded-full">
                {dict.passkeyTab}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="sign-in" className="pt-4">
              <form onSubmit={handleEmailSignIn}>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="fibup-email">Email address</FieldLabel>
                    <Input
                      id="fibup-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="fibup-password">Password</FieldLabel>
                    <Input
                      id="fibup-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                  </Field>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={busy}
                    className="fibup-press h-10 w-full rounded-full"
                  >
                    {busy && <Spinner data-icon="inline-start" />}
                    {dict.signIn}
                  </Button>
                </FieldGroup>
              </form>
            </TabsContent>

            <TabsContent value="sign-up" className="pt-4">
              <form onSubmit={handleEmailSignUp}>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="fibup-name">Name</FieldLabel>
                    <Input
                      id="fibup-name"
                      required
                      autoComplete="name"
                      placeholder="Ada Lovelace"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="fibup-signup-email">
                      Email address
                    </FieldLabel>
                    <Input
                      id="fibup-signup-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="fibup-signup-password">
                      Password
                    </FieldLabel>
                    <Input
                      id="fibup-signup-password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-10 rounded-xl"
                    />
                    <FieldDescription>At least 8 characters.</FieldDescription>
                  </Field>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={busy}
                    className="fibup-press h-10 w-full rounded-full"
                  >
                    {busy && <Spinner data-icon="inline-start" />}
                    Create account
                  </Button>
                </FieldGroup>
              </form>
            </TabsContent>

            <TabsContent value="passkey" className="pt-4">
              <div className="flex flex-col gap-4">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Sign in with a passkey you already registered. Create an
                  account first if this device does not have one yet.
                </p>
                <Button
                  type="button"
                  size="lg"
                  disabled={busy}
                  onClick={handlePasskeySignIn}
                  className="fibup-press h-10 w-full rounded-full"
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

            <Separator className="my-4" />

            <DeveloperModeSwitchRow
              enabled={devMode}
              onToggle={toggleDevMode}
            />
          </Tabs>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-2xl border bg-muted/35 p-3.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium">Biometric Passkey</span>
                <span className="text-xs text-muted-foreground">
                  Instant sign-in on this device
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={handleRegisterPasskey}
                className="fibup-press rounded-full"
              >
                <KeyRoundIcon data-icon="inline-start" />
                Add Passkey
              </Button>
            </div>

            <DeveloperModeSwitchRow
              enabled={devMode}
              onToggle={toggleDevMode}
            />

            {devMode && (
              <form onSubmit={handleSavePubkey}>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="fibup-pubkey">
                      Fiber Node Pubkey (optional)
                    </FieldLabel>
                    <Input
                      id="fibup-pubkey"
                      placeholder="02... or 03... (66 hex chars)"
                      className="h-10 rounded-xl font-mono text-xs"
                      value={fiberPubkey}
                      onChange={(e) => setFiberPubkey(e.target.value)}
                    />
                    <FieldDescription>
                      Saved on your profile for upcoming keysend cashback and
                      agent payouts (roadmap).
                    </FieldDescription>
                  </Field>
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    className="fibup-press rounded-full px-4"
                  >
                    Save Pubkey
                  </Button>
                </FieldGroup>
              </form>
            )}

            <Separator />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={handleSignOut}
              className="justify-start rounded-full text-muted-foreground hover:text-foreground"
            >
              <LogOutIcon data-icon="inline-start" />
              {dict.signOut}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function DeveloperModeSwitchRow({
  enabled,
  onToggle,
}: {
  enabled: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border bg-muted/35 p-3.5">
      <div className="flex items-start gap-2.5">
        <TerminalIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium">Developer Mode</span>
          <span className="text-xs text-muted-foreground">
            Show 402 API, sandbox controls, and protocol tools
          </span>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Toggle Developer Mode"
        onClick={onToggle}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          enabled
            ? "border-primary bg-primary"
            : "border-border bg-muted-foreground/25"
        )}
      >
        <span
          className={cn(
            "pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform",
            enabled ? "translate-x-5.5" : "translate-x-0.5"
          )}
        />
      </button>
    </div>
  )
}
