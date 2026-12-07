"use client"

import { createAuthClient } from "better-auth/react"
import { anonymousClient, emailOTPClient } from "better-auth/client/plugins"
import { passkeyClient } from "@better-auth/passkey/client"

export const authClient = createAuthClient({
  plugins: [anonymousClient(), emailOTPClient(), passkeyClient()],
})
