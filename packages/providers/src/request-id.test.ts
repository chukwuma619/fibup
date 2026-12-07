import { describe, expect, test } from "bun:test"

import { createRequestId, isValidRequestId } from "./request-id.js"

const LAGOS_1830 = new Date("2026-12-07T17:30:00.000Z")

describe("createRequestId", () => {
  test("prefixes the suffix with Africa/Lagos YYYYMMDDHHmm", () => {
    expect(createRequestId("abc", LAGOS_1830)).toBe("202612071830abc")
  })

  test("a UTC evening instant is already the next calendar day in Lagos", () => {
    expect(createRequestId("abc", new Date("2026-12-07T23:30:00.000Z"))).toBe(
      "202612080030abc"
    )
  })

  test("a UTC midnight instant is 01:00 in Lagos, not the UTC prefix", () => {
    const utcMidnight = new Date("2026-12-08T00:00:00.000Z")
    expect(createRequestId("abc", utcMidnight)).toBe("202612080100abc")
    expect(isValidRequestId("202612080000abc", utcMidnight)).toBe(false)
    expect(isValidRequestId("202612080100abc", utcMidnight)).toBe(true)
  })

  test("rejects an empty or invalid suffix", () => {
    expect(() => createRequestId("", LAGOS_1830)).toThrow(/suffix/)
    expect(() => createRequestId("bad suffix", LAGOS_1830)).toThrow(/suffix/)
    expect(() => createRequestId("bad-suffix", LAGOS_1830)).toThrow(/suffix/)
    expect(() => createRequestId("a".repeat(21), LAGOS_1830)).toThrow(/suffix/)
    expect(createRequestId("a".repeat(20), LAGOS_1830)).toBe(
      `202612071830${"a".repeat(20)}`
    )
  })
})

describe("isValidRequestId", () => {
  test("accepts the Lagos prefix for that minute only", () => {
    expect(isValidRequestId("202612071830abc", LAGOS_1830)).toBe(true)
    expect(
      isValidRequestId(createRequestId("abc", LAGOS_1830), LAGOS_1830)
    ).toBe(true)
  })

  test("rejects a UTC prefix that is an hour off", () => {
    expect(isValidRequestId("202612071730abc", LAGOS_1830)).toBe(false)
  })

  test("rejects the neighbouring minute, a short id, and a bad suffix", () => {
    expect(isValidRequestId("202612071829abc", LAGOS_1830)).toBe(false)
    expect(isValidRequestId("202612071831abc", LAGOS_1830)).toBe(false)
    expect(isValidRequestId("202612071830", LAGOS_1830)).toBe(false)
    expect(isValidRequestId("202612071830bad-id", LAGOS_1830)).toBe(false)
  })
})
