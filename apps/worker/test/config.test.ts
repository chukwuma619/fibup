import { describe, expect, test } from "bun:test"

import { readWorkerConfig } from "../src/config.ts"

const SECRET = "11".repeat(32)

function env(
  overrides: Record<string, string | undefined> = {}
): Record<string, string | undefined> {
  return {
    DATABASE_URL: "postgres://fibup@localhost/fibup",
    APP_SECRET: SECRET,
    FIBER_RPC_URL: "http://127.0.0.1:8227",
    COINGECKO_API_KEY: "demo-key",
    DEMO_MODE: "true",
    ...overrides,
  }
}

describe("readWorkerConfig", () => {
  test("uses the testnet currency and ckb_hash when they are omitted", () => {
    const config = readWorkerConfig(env({ FIBER_RPC_URL: undefined }))

    expect(config.currency).toBe("Fibt")
    expect(config.hashAlgorithm).toBe("ckb_hash")
    expect(config.fiberRpcUrl).toBe("http://127.0.0.1:8227")
    expect(config.pollMs).toBe(2_000)
    expect(config.vtpass).toBeUndefined()
    expect(config.appSecret).toHaveLength(32)
  })

  test("requires VTpass keys outside demo mode", () => {
    expect(() => readWorkerConfig(env({ DEMO_MODE: "false" }))).toThrow(
      "VTPASS_API_KEY"
    )
  })

  test("rejects a short poll interval and a partial VTpass key set", () => {
    expect(() => readWorkerConfig(env({ WORKER_POLL_MS: "199" }))).toThrow(
      "WORKER_POLL_MS"
    )
    expect(() => readWorkerConfig(env({ VTPASS_API_KEY: "only-one" }))).toThrow(
      "must all be set"
    )
    expect(() =>
      readWorkerConfig(env({ FIBER_RPC_URL: "ftp://node" }))
    ).toThrow("FIBER_RPC_URL")
  })
})
