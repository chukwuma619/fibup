import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { nextCookies } from "better-auth/next-js"
import { anonymous } from "better-auth/plugins/anonymous"
import { emailOTP } from "better-auth/plugins/email-otp"
import { passkey } from "@better-auth/passkey"
import { Resend } from "resend"

import { authSchema, getDb, migrateAnonymousUserData } from "@workspace/db/web"

const DEV_FALLBACK_SECRET =
  "fibup-dev-only-auth-secret-change-in-production-32b"

function buildAuth() {
  const baseURL = (
    process.env.BETTER_AUTH_URL?.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "")
  const parsedUrl = new URL(baseURL)
  const secret =
    process.env.BETTER_AUTH_SECRET?.trim() ||
    (process.env.NODE_ENV === "production" ? "" : DEV_FALLBACK_SECRET)

  return betterAuth({
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: authSchema,
    }),
    secret,
    baseURL,
    user: {
      additionalFields: {
        fiberPubkey: {
          type: "string",
          required: false,
          defaultValue: null,
          input: false,
        },
      },
    },
    plugins: [
      anonymous({
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await migrateAnonymousUserData(anonymousUser.user.id, newUser.user.id)
        },
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        sendVerificationOTP: async ({ email, otp, type }) => {
          await sendOtpEmail({ email, otp, type })
        },
      }),
      passkey({
        rpID: parsedUrl.hostname,
        rpName: "Fibup",
        origin: parsedUrl.origin,
      }),
      nextCookies(),
    ],
  })
}

async function sendOtpEmail(input: {
  email: string
  otp: string
  type: "sign-in" | "email-verification" | "forget-password" | "change-email"
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim() || "Fibup <noreply@fibup.app>"
  if (!apiKey) {
    console.info(
      `[Fibup Auth] Email OTP (${input.type}) for ${input.email}: ${input.otp}`
    )
    return
  }
  const resend = new Resend(apiKey)
  await resend.emails.send({
    from,
    to: input.email,
    subject: `Your Fibup verification code: ${input.otp}`,
    text: `Use this 6-digit verification code to sign in to Fibup: ${input.otp}\n\nThis code expires in 10 minutes.`,
  })
}

export type AuthInstance = ReturnType<typeof buildAuth>

declare global {
  var __fibupAuth: AuthInstance | undefined
}

export function getAuth(): AuthInstance {
  if (globalThis.__fibupAuth === undefined) {
    globalThis.__fibupAuth = buildAuth()
  }
  return globalThis.__fibupAuth
}
