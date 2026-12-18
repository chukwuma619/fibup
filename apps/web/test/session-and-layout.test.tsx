import { PassThrough } from "node:stream"
import { beforeEach, describe, expect, mock, test } from "bun:test"
import React from "react"

type MockSession = {
  user: {
    id: string
    name: string
    email: string
    isAnonymous: boolean
  }
  session: {
    id: string
    userId: string
  }
}

let currentSession: MockSession | null = null
let getSessionCallCount = 0
let countOrdersCallCount = 0
let listOrdersCallCount = 0
let countOrdersShouldThrow = false
let lastHeaderOrderCount: number | undefined

mock.module("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: () => undefined,
  }),
}))

mock.module("next/font/google", () => ({
  Inter: () => ({ variable: "--font-sans" }),
  Geist_Mono: () => ({ variable: "--font-mono" }),
}))

mock.module("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`)
  },
}))

mock.module("next/link", () => ({
  default: ({ children, href }: { children?: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
}))

mock.module("@/app/globals.css", () => ({}))
mock.module("../app/globals.css", () => ({}))

mock.module("@/lib/auth", () => ({
  getAuth: () => ({
    api: {
      getSession: async () => {
        getSessionCallCount += 1
        return currentSession
      },
    },
  }),
}))

const actualDbWeb = await import("@workspace/db/web")

mock.module("@workspace/db/web", () => ({
  ...actualDbWeb,
  countOrdersForUser: async (userId: string) => {
    countOrdersCallCount += 1
    if (countOrdersShouldThrow) {
      throw new Error("db unavailable")
    }
    return userId === "user-123" ? 4 : 0
  },
  listOrdersForUser: async () => {
    listOrdersCallCount += 1
    return []
  },
  listPayRequestsForUser: async () => [],
  listSavedRecipients: async () => [],
}))

mock.module("@/components/app-providers", () => ({
  AppProviders: ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}))

mock.module("@/components/auth/session-bootstrap", () => ({
  SessionBootstrap: () => null,
}))

mock.module("@/components/brand-logo", () => ({
  FibupLogo: () => React.createElement("span", null, "Fibup"),
}))

mock.module("@/components/developer-mode-provider", () => ({
  DeveloperModeFooterToggle: () =>
    React.createElement("span", null, "Developer Mode: Off"),
}))

mock.module("@/components/locale-provider", () => ({
  LocaleProvider: ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}))

mock.module("@/components/site-header", () => ({
  SiteHeader: ({ orderCount }: { orderCount?: number }) => {
    lastHeaderOrderCount = orderCount
    return React.createElement("header", {
      "data-order-count": String(orderCount ?? 0),
    })
  },
}))

mock.module("@/components/orders/history-view", () => ({
  HistoryView: () => React.createElement("section", null, "orders-history"),
}))

type RscServerModule = {
  renderToPipeableStream: (
    model: React.ReactNode,
    webpackMap: Record<string, unknown>
  ) => { pipe: (destination: NodeJS.WritableStream) => NodeJS.WritableStream }
}

const rscServerPath = "next/dist/compiled/react-server-dom-webpack/server.node"
const { renderToPipeableStream } = (await import(
  rscServerPath
)) as RscServerModule
const { getServerSession } = await import("@/lib/session")
const { default: RootLayout } = await import("@/app/[country]/[lang]/layout")
const { default: OrdersHistoryPage } =
  await import("@/app/[country]/[lang]/orders/page")

async function renderServerElement(element: React.ReactNode): Promise<string> {
  const { pipe } = renderToPipeableStream(element, {})
  const stream = new PassThrough()
  const chunks: Buffer[] = []
  const done = new Promise<string>((resolve, reject) => {
    stream.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk)
    })
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    stream.on("error", reject)
  })
  pipe(stream)
  return done
}

beforeEach(() => {
  currentSession = {
    user: {
      id: "user-123",
      name: "Test Buyer",
      email: "buyer@example.test",
      isAnonymous: true,
    },
    session: {
      id: "sess-1",
      userId: "user-123",
    },
  }
  getSessionCallCount = 0
  countOrdersCallCount = 0
  listOrdersCallCount = 0
  countOrdersShouldThrow = false
  lastHeaderOrderCount = undefined
})

describe("getServerSession caching and RootLayout order count", () => {
  test("getServerSession invokes auth.api.getSession once per React render scope", async () => {
    async function FirstConsumer() {
      const session = await getServerSession()
      return <span>{session?.user.id ?? "none"}</span>
    }

    async function SecondConsumer() {
      const session = await getServerSession()
      return <span>{session?.user.id ?? "none"}</span>
    }

    async function RenderTree() {
      const session = await getServerSession()
      return (
        <div>
          {session?.user.id ?? "none"}
          <FirstConsumer />
          <SecondConsumer />
        </div>
      )
    }

    await renderServerElement(<RenderTree />)
    expect(getSessionCallCount).toBe(1)

    // A separate request/render scope must re-fetch rather than leak across requests.
    await renderServerElement(<RenderTree />)
    expect(getSessionCallCount).toBe(2)
  })

  test("RootLayout uses countOrdersForUser instead of listOrdersForUser and shares cached session with OrdersHistoryPage", async () => {
    await renderServerElement(
      <RootLayout params={Promise.resolve({ country: "ng", lang: "en" })}>
        <OrdersHistoryPage />
      </RootLayout>
    )

    expect(getSessionCallCount).toBe(1)
    expect(countOrdersCallCount).toBe(1)
    expect(listOrdersCallCount).toBe(1)
    expect(lastHeaderOrderCount).toBe(4)
  })

  test("RootLayout skips countOrdersForUser when session is null", async () => {
    currentSession = null

    await renderServerElement(
      <RootLayout params={Promise.resolve({ country: "ng", lang: "en" })}>
        <main>storefront</main>
      </RootLayout>
    )

    expect(getSessionCallCount).toBe(1)
    expect(countOrdersCallCount).toBe(0)
    expect(listOrdersCallCount).toBe(0)
    expect(lastHeaderOrderCount).toBe(0)
  })

  test("RootLayout defaults orderCount to 0 when countOrdersForUser throws", async () => {
    countOrdersShouldThrow = true

    await renderServerElement(
      <RootLayout params={Promise.resolve({ country: "ng", lang: "en" })}>
        <main>storefront</main>
      </RootLayout>
    )

    expect(countOrdersCallCount).toBe(1)
    expect(listOrdersCallCount).toBe(0)
    expect(lastHeaderOrderCount).toBe(0)
  })
})
