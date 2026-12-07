import { createDb, setDb } from "@workspace/db"
import { FiberClient } from "@workspace/fiber"
import { MockProvider, VtpassProvider } from "@workspace/providers"

import { readWorkerConfig } from "./config.ts"
import { refreshPrice } from "./jobs/prices.ts"
import { runOnce, type WorkerProviders } from "./runner.ts"

const config = readWorkerConfig(process.env)
setDb(createDb(config.databaseUrl))

const fiber = new FiberClient(config.fiberRpcUrl)
const providers: WorkerProviders = {
  mock: new MockProvider(),
}
if (config.vtpass !== undefined) {
  providers.vtpass = new VtpassProvider(config.vtpass.keys, {
    baseUrl: config.vtpass.baseUrl,
  })
}

let stopped = false
process.on("SIGINT", stop)
process.on("SIGTERM", stop)

console.info(
  `Fibup worker polling ${config.fiberRpcUrl} every ${config.pollMs}ms`
)

while (!stopped) {
  const now = new Date()
  try {
    const price = await refreshPrice({
      apiKey: config.coinGeckoApiKey,
      now,
    })
    if (price === "stale") {
      console.error("price tick is older than 5 minutes; quotes stay closed")
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "price poll failed")
  }

  try {
    const result = await runOnce({
      appSecret: config.appSecret,
      fiber,
      providers,
      currency: config.currency,
      hashAlgorithm: config.hashAlgorithm,
      now,
    })
    for (const failure of result.failures) {
      console.error(`${failure.orderId}: ${failure.message}`)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "order pass failed")
  }

  await Bun.sleep(config.pollMs)
}

function stop(): void {
  stopped = true
}
