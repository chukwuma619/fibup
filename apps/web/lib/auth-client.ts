"use client"

import { passkeyClient } from "@better-auth/passkey/client"
import {
  anonymousClient,
  inferAdditionalFields,
} from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

import type { Auth } from "@/lib/auth"

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<Auth>(), anonymousClient(), passkeyClient()],
})
