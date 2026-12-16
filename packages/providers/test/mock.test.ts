import { describe, expect, test } from "bun:test"

import { ProviderError } from "../src/errors.ts"
import { MockProvider } from "../src/mock.ts"
import { lagosRequestId } from "../src/request-id.ts"
import {
  SANDBOX_NO_RESPONSE_PHONE,
  SANDBOX_PENDING_PHONE,
  SANDBOX_POSTPAID_METER,
  SANDBOX_PREPAID_METER,
  SANDBOX_SMARTCARD,
  SANDBOX_SUCCESS_PHONE,
  SANDBOX_TIMEOUT_PHONE,
  SANDBOX_UNEXPECTED_PHONE,
  type TopupRequest,
} from "../src/types.ts"

const NOW = new Date("2026-12-07T12:00:00.000Z")

function airtime(recipient: string, suffix = "abc"): TopupRequest {
  return {
    product: "airtime",
    network: "mtn",
    recipient,
    amount: 500,
    currency: "NGN",
    requestId: lagosRequestId(NOW, suffix),
  }
}

describe("mock provider", () => {
  test("delivers, stays pending, or fails from the dummy phone", async () => {
    const provider = new MockProvider(() => NOW)
    await expect(
      provider.purchase(airtime(SANDBOX_SUCCESS_PHONE, "ok"))
    ).resolves.toMatchObject({
      status: "delivered",
    })
    await expect(
      provider.purchase(airtime(SANDBOX_PENDING_PHONE, "wait"))
    ).resolves.toMatchObject({
      status: "pending",
    })
    await expect(
      provider.purchase(airtime("08099999999", "no"))
    ).resolves.toMatchObject({
      status: "failed",
    })
  })

  test("replays a stored purchase and surfaces gateway errors", async () => {
    const provider = new MockProvider(() => NOW)
    const request = airtime(SANDBOX_SUCCESS_PHONE, "replay")
    const first = await provider.purchase(request)
    const again = await provider.requery(request.requestId)
    expect(again).toEqual(first)

    await expect(
      provider.purchase(airtime(SANDBOX_TIMEOUT_PHONE, "time"))
    ).rejects.toMatchObject({
      code: "timeout",
    })
    await expect(
      provider.purchase(airtime(SANDBOX_NO_RESPONSE_PHONE, "empty"))
    ).rejects.toBeInstanceOf(ProviderError)
    await expect(
      provider.purchase(airtime(SANDBOX_UNEXPECTED_PHONE, "bad"))
    ).rejects.toMatchObject({ code: "unexpected" })
  })

  test("issues a dummy meter or TV token and verifies known billers", async () => {
    const provider = new MockProvider(() => NOW)
    const meter = await provider.purchase({
      product: "electricity",
      network: "ikeja-electric",
      recipient: SANDBOX_PREPAID_METER,
      amount: 2000,
      currency: "NGN",
      variationCode: "prepaid",
      requestId: lagosRequestId(NOW, "meter"),
    })
    expect(meter.status).toBe("delivered")
    expect(meter.token?.replaceAll("-", "")).toHaveLength(20)

    const tv = await provider.purchase({
      product: "tv",
      network: "dstv",
      recipient: SANDBOX_SMARTCARD,
      amount: 5100,
      currency: "NGN",
      variationCode: "dstv-yanga",
      requestId: lagosRequestId(NOW, "tv"),
    })
    expect(tv.token?.startsWith("TV-")).toBe(true)

    await expect(
      provider.verifyRecipient({
        product: "electricity",
        network: "eko-electric",
        recipient: SANDBOX_POSTPAID_METER,
      })
    ).resolves.toMatchObject({ valid: true, meterType: "POSTPAID" })
    await expect(
      provider.verifyRecipient({
        product: "tv",
        network: "gotv",
        recipient: SANDBOX_SMARTCARD,
      })
    ).resolves.toMatchObject({ valid: true, currentBouquet: "GOtv Jolli" })
    await expect(
      provider.verifyRecipient({
        product: "electricity",
        network: "ikeja-electric",
        recipient: SANDBOX_POSTPAID_METER,
        variationCode: "prepaid",
      })
    ).resolves.toMatchObject({ valid: false })
    await expect(
      provider.verifyRecipient({
        product: "airtime" as "tv",
        network: "mtn",
        recipient: SANDBOX_SMARTCARD,
      })
    ).rejects.toBeInstanceOf(ProviderError)
    await expect(
      provider.verifyRecipient({
        product: "tv",
        network: "dstv",
        recipient: "0000000000",
      })
    ).resolves.toMatchObject({ valid: false })

    await expect(
      provider.verifyRecipient({
        product: "electricity",
        network: "ecg-ghana",
        recipient: SANDBOX_PREPAID_METER,
      })
    ).resolves.toMatchObject({
      valid: true,
      customerName: "KWAME MENSAH (SANDBOX)",
      address: "18 Independence Ave, Osu, Accra",
      meterType: "PREPAID",
    })
    await expect(
      provider.verifyRecipient({
        product: "electricity",
        network: "kplc-kenya",
        recipient: SANDBOX_POSTPAID_METER,
      })
    ).resolves.toMatchObject({
      valid: true,
      customerName: "BRIAN OTIENO (SANDBOX)",
      address: "45 Waiyaki Way, Westlands, Nairobi",
      meterType: "POSTPAID",
    })
    await expect(
      provider.verifyRecipient({
        product: "tv",
        network: "gotv-kenya",
        recipient: SANDBOX_SMARTCARD,
      })
    ).resolves.toMatchObject({
      valid: true,
      customerName: "AMINA HASSAN (SANDBOX)",
      currentBouquet: "GOtv Plus (KE)",
    })
    await expect(
      provider.verifyRecipient({
        product: "tv",
        network: "sky-uk",
        recipient: SANDBOX_SMARTCARD,
      })
    ).resolves.toMatchObject({
      valid: true,
      customerName: "OLIVER SMITH (SANDBOX)",
      currentBouquet: "Sky Entertainment",
    })
    await expect(
      provider.verifyRecipient({
        product: "tv",
        network: "canal-plus",
        recipient: SANDBOX_SMARTCARD,
      })
    ).resolves.toMatchObject({
      valid: true,
      customerName: "CAMILLE LAURENT (SANDBOX)",
      currentBouquet: "Canal+ Sport",
    })
  })

  test("fulfills native GH, KE, GB, and FR canonical networks directly", async () => {
    const provider = new MockProvider(() => NOW)
    const ke = await provider.purchase({
      product: "data",
      network: "safaricom",
      recipient: SANDBOX_SUCCESS_PHONE,
      amount: 500,
      currency: "KES",
      variationCode: "ke-saf-5gb",
      requestId: lagosRequestId(NOW, "kes"),
    })
    expect(ke.status).toBe("delivered")

    const gh = await provider.purchase({
      product: "electricity",
      network: "ecg-ghana",
      recipient: SANDBOX_PREPAID_METER,
      amount: 50,
      currency: "GHS",
      variationCode: "prepaid",
      requestId: lagosRequestId(NOW, "ghs"),
    })
    expect(gh.status).toBe("delivered")
    expect(gh.token?.replaceAll("-", "")).toHaveLength(20)

    const fr = await provider.purchase({
      product: "airtime",
      network: "orange-france",
      recipient: SANDBOX_SUCCESS_PHONE,
      amount: 15,
      currency: "EUR",
      requestId: lagosRequestId(NOW, "eur"),
    })
    expect(fr.status).toBe("delivered")

    const frFail = await provider.purchase({
      product: "airtime",
      network: "orange-france",
      recipient: "0612345678",
      amount: 15,
      currency: "EUR",
      requestId: lagosRequestId(NOW, "eurf"),
    })
    expect(frFail.status).toBe("failed")

    const gb = await provider.purchase({
      product: "tv",
      network: "sky-uk",
      recipient: SANDBOX_SMARTCARD,
      amount: 35,
      currency: "GBP",
      variationCode: "gb-sky-entertainment",
      requestId: lagosRequestId(NOW, "gbp"),
    })
    expect(gb.status).toBe("delivered")
    expect(gb.token?.startsWith("TV-")).toBe(true)
  })

  test("issues an eSIM install code and a gift-card voucher", async () => {
    const provider = new MockProvider(() => NOW)
    const esim = await provider.purchase({
      product: "esim",
      network: "nigeria-esim",
      recipient: "buyer@example.com",
      amount: 7.5,
      currency: "USD",
      variationCode: "ng-3gb-15d",
      requestId: lagosRequestId(NOW, "esim"),
    })
    expect(esim.status).toBe("delivered")
    expect(esim.token).toMatch(/^LPA:1\$smdp\.fibup\.io\$FBP-/)

    await expect(
      provider.purchase({
        ...airtime(SANDBOX_SUCCESS_PHONE, "baddec"),
        amount: 10.125,
      })
    ).rejects.toMatchObject({ code: "invalid" })

    const card = await provider.purchase({
      product: "gift-card",
      network: "steam",
      recipient: "Buyer@Example.com",
      amount: 15800,
      currency: "NGN",
      variationCode: "usd-10",
      requestId: lagosRequestId(NOW, "card"),
    })
    expect(card.status).toBe("delivered")
    expect(card.token).toMatch(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/)
  })

  test("bounds in-memory purchase cache and recovers evicted entries via resolveRequest", async () => {
    const recovered = new Map<string, TopupRequest>()
    const provider = new MockProvider({
      now: () => NOW,
      resolveRequest: async (requestId) => recovered.get(requestId) ?? null,
    })
    let firstId = ""
    for (let i = 0; i < 1005; i += 1) {
      const req = airtime(SANDBOX_SUCCESS_PHONE, `b${i}`)
      if (i === 0) firstId = req.requestId
      recovered.set(req.requestId, req)
      await provider.purchase(req)
    }
    const replayed = await provider.requery(firstId)
    expect(replayed.status).toBe("delivered")
    expect(replayed.requestId).toBe(firstId)
  })
})
