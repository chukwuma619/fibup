import { createSavedRecipient, listSavedRecipients } from "@workspace/db/web"
import { toMinorUnits } from "@workspace/pricing"
import {
  isFiatCurrency,
  type Network,
  type Product,
} from "@workspace/providers"

import {
  NO_STORE_HEADERS,
  errorResponse,
  readJsonObject,
  requireTextField,
} from "@/lib/orders-api"
import { serializeSavedRecipient } from "@/lib/serialize"
import { getServerSession } from "@/lib/session"

export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  try {
    const session = await getServerSession()
    if (session === null) {
      return Response.json({ recipients: [] }, { headers: NO_STORE_HEADERS })
    }
    const items = await listSavedRecipients(session.user.id)
    return Response.json(
      { recipients: items.map(serializeSavedRecipient) },
      { headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const session = await getServerSession()
    if (session === null) {
      return Response.json(
        { error: "Session required" },
        { status: 401, headers: NO_STORE_HEADERS }
      )
    }
    const body = await readJsonObject(request)
    const currency = String(body.currency ?? "")
    if (!isFiatCurrency(currency)) {
      return Response.json(
        { error: "currency must be NGN, GHS, KES, GBP, EUR, or USD" },
        { status: 400, headers: NO_STORE_HEADERS }
      )
    }
    const rawAmount = body.defaultAmount
    const defaultAmountMinor =
      rawAmount === undefined ||
      rawAmount === null ||
      (typeof rawAmount === "string" && rawAmount.trim().length === 0)
        ? undefined
        : toMinorUnits(Number(rawAmount))

    const label = requireTextField(body.label, "label", 60)
    const created = await createSavedRecipient({
      userId: session.user.id,
      label,
      product: String(body.product ?? "") as Product,
      network: String(body.network ?? "") as Network,
      recipient: String(body.recipient ?? ""),
      variationCode:
        typeof body.variationCode === "string" ? body.variationCode : undefined,
      currency,
      defaultAmountMinor,
    })
    return Response.json(
      { recipient: serializeSavedRecipient(created) },
      { status: 201, headers: NO_STORE_HEADERS }
    )
  } catch (error) {
    return errorResponse(error)
  }
}
