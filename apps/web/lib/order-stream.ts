import { listenOrderEvents, type OrderEvent } from "@workspace/db/events"

type Listener = (event: OrderEvent) => void

const RECONNECT_BASE_MS = 2_000
const RECONNECT_MAX_MS = 30_000

class OrderEventHub {
  private readonly subscribers = new Map<string, Set<Listener>>()
  private connection: { close: () => Promise<void> } | null = null
  private connecting: Promise<void> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private reconnectAttempt = 0

  subscribe(orderId: string, listener: Listener): () => void {
    let set = this.subscribers.get(orderId)
    if (set === undefined) {
      set = new Set()
      this.subscribers.set(orderId, set)
    }
    set.add(listener)
    void this.ensureConnected()
    return () => {
      const current = this.subscribers.get(orderId)
      if (current === undefined) return
      current.delete(listener)
      if (current.size === 0) {
        this.subscribers.delete(orderId)
      }
      if (this.subscribers.size === 0 && this.reconnectTimer !== null) {
        clearTimeout(this.reconnectTimer)
        this.reconnectTimer = null
      }
    }
  }

  waitForEvent(orderId: string, timeoutMs: number): Promise<OrderEvent | null> {
    return new Promise((resolve) => {
      let settled = false
      const finish = (event: OrderEvent | null) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        unsubscribe()
        resolve(event)
      }
      const unsubscribe = this.subscribe(orderId, (event) => {
        finish(event)
      })
      const timer = setTimeout(() => finish(null), timeoutMs)
    })
  }

  private async ensureConnected(): Promise<void> {
    if (this.connection !== null || this.connecting !== null) return
    const databaseUrl = process.env.DATABASE_URL?.trim()
    if (!databaseUrl) return
    this.connecting = listenOrderEvents(
      databaseUrl,
      (event) => {
        const listeners = this.subscribers.get(event.orderId)
        if (listeners === undefined) return
        for (const listener of listeners) {
          listener(event)
        }
      },
      () => {
        void this.resetConnection()
      }
    )
      .then((conn) => {
        this.connection = conn
        this.reconnectAttempt = 0
      })
      .catch(() => {
        this.connection = null
        this.scheduleReconnect()
      })
      .finally(() => {
        this.connecting = null
      })
    await this.connecting
  }

  private async resetConnection(): Promise<void> {
    const conn = this.connection
    this.connection = null
    if (conn !== null) {
      await conn.close().catch(() => undefined)
    }
    this.scheduleReconnect()
  }

  private scheduleReconnect(): void {
    if (this.subscribers.size === 0 || this.reconnectTimer !== null) return
    const delay = Math.min(
      RECONNECT_MAX_MS,
      RECONNECT_BASE_MS * 2 ** Math.min(this.reconnectAttempt, 4)
    )
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.subscribers.size > 0) {
        void this.ensureConnected()
      }
    }, delay)
  }
}

declare global {
  var __fibupOrderEventHub: OrderEventHub | undefined
}

export function getOrderEventHub(): OrderEventHub {
  if (globalThis.__fibupOrderEventHub === undefined) {
    globalThis.__fibupOrderEventHub = new OrderEventHub()
  }
  return globalThis.__fibupOrderEventHub
}
