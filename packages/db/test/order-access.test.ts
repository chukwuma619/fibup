import { expect, test } from "bun:test"

import { assertWebOrderGrants } from "../src/order-columns.ts"

test("web order grants exclude fiber secrets", () => {
  expect(() => assertWebOrderGrants()).not.toThrow()
})
