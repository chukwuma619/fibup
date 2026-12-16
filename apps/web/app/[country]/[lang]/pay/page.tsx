import { freshPriceTick, latestPriceTick } from "@workspace/db/web"

import { CreatePayRequest } from "@/components/pay/create-pay-request"
import { defaultLiveRates, ratesFromTick, type LiveRates } from "@/lib/markets"

export const dynamic = "force-dynamic"

export default async function PayCreatorPage({
  searchParams,
}: {
  searchParams: Promise<{
    product?: string
    network?: string
    recipient?: string
    variation?: string
    amount?: string
    currency?: string
  }>
}) {
  const prefill = await searchParams
  let rates: LiveRates = defaultLiveRates()
  try {
    const tick = (await freshPriceTick(new Date())) ?? (await latestPriceTick())
    if (tick) rates = ratesFromTick(tick)
  } catch {
    // Database may not be running in frontend-only mode; keep fallback rates.
  }
  return <CreatePayRequest prefill={prefill} rates={rates} />
}
