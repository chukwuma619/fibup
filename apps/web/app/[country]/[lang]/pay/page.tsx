import { CreatePayRequest } from "@/components/pay/create-pay-request"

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
  return <CreatePayRequest prefill={prefill} />
}
