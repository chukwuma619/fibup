import {
  listenOrderEvents,
  type ListenOrderEventsCallbacks,
  type OrderEvent,
  type OrderEventListenerHandle,
} from "@workspace/db/events"
import { readPublicOrderById, type PublicOrder } from "@workspace/db/web"

export type ListenHealthState = "idle" | "connecting" | "healthy" | "degraded"

type EventListener = (event: OrderEvent) => void
type OrderSnapshotListener = (order: PublicOrder) => void

type OrderRefreshState = {
  inFlight: Promise<void> | null
  pendingRerun: boolean
}

export type OrderEventHubOptions = {
  databaseUrl?: () => string | undefined
  listen?: (
    databaseUrl: string,
    onEvent: (event: OrderEvent) => void,
    callbacks: ListenOrderEventsCallbacks
  ) => Promise<OrderEventListenerHandle>
  fetchOrder?: (orderId: string) => Promise<PublicOrder | null>
  fallbackPollMs?: number
  baseReconnectDelayMs?: number
  maxReconnectDelayMs?: number
}

const DEFAULT_FALLBACK_POLL_MS = 4_000
const DEFAULT_BASE_RECONNECT_DELAY_MS = 500
const DEFAULT_MAX_RECONNECT_DELAY_MS = 15_000

export class OrderEventHub {
  private readonly eventSubscribers = new Map<string, Set<EventListener>>()
  private readonly orderSubscribers = new Map<
    string,
    Set<OrderSnapshotListener>
  >()
  private readonly refreshStates = new Map<string, OrderRefreshState>()

  private readonly getDatabaseUrl: () => string | undefined
  private readonly listenFn: (
    databaseUrl: string,
    onEvent: (event: OrderEvent) => void,
    callbacks: ListenOrderEventsCallbacks
  ) => Promise<OrderEventListenerHandle>
  private readonly fetchOrderFn: (
    orderId: string
  ) => Promise<PublicOrder | null>
  private readonly fallbackPollMs: number
  private readonly baseReconnectDelayMs: number
  private readonly maxReconnectDelayMs: number

  private connection: OrderEventListenerHandle | null = null
  private connecting: Promise<void> | null = null
  private connectionEpoch = 0
  private health: ListenHealthState = "idle"
  private reconnectAttempt = 0
  private needsCatchUp = false
  private readonly pendingConnectRefreshes = new Set<string>()
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private fallbackPollTimer: ReturnType<typeof setInterval> | null = null

  constructor(options: OrderEventHubOptions = {}) {
    this.getDatabaseUrl =
      options.databaseUrl ?? (() => process.env.DATABASE_URL?.trim())
    this.listenFn =
      options.listen ??
      ((url, onEvent, callbacks) => listenOrderEvents(url, onEvent, callbacks))
    this.fetchOrderFn = options.fetchOrder ?? readPublicOrderById
    this.fallbackPollMs = options.fallbackPollMs ?? DEFAULT_FALLBACK_POLL_MS
    this.baseReconnectDelayMs =
      options.baseReconnectDelayMs ?? DEFAULT_BASE_RECONNECT_DELAY_MS
    this.maxReconnectDelayMs =
      options.maxReconnectDelayMs ?? DEFAULT_MAX_RECONNECT_DELAY_MS
  }

  getHealth(): ListenHealthState {
    return this.health
  }

  getSubscriberCount(): number {
    let total = 0
    for (const set of this.eventSubscribers.values()) total += set.size
    for (const set of this.orderSubscribers.values()) total += set.size
    return total
  }

  private hasSubscribers(): boolean {
    return this.eventSubscribers.size > 0 || this.orderSubscribers.size > 0
  }

  subscribe(orderId: string, listener: EventListener): () => void {
    let set = this.eventSubscribers.get(orderId)
    if (set === undefined) {
      set = new Set()
      this.eventSubscribers.set(orderId, set)
    }
    set.add(listener)
    this.ensureActive()
    return () => {
      const current = this.eventSubscribers.get(orderId)
      if (current === undefined) return
      current.delete(listener)
      if (current.size === 0) {
        this.eventSubscribers.delete(orderId)
      }
      this.maybeIdle()
    }
  }

  subscribeOrder(orderId: string, listener: OrderSnapshotListener): () => void {
    let set = this.orderSubscribers.get(orderId)
    if (set === undefined) {
      set = new Set()
      this.orderSubscribers.set(orderId, set)
    }
    set.add(listener)
    this.ensureActive()
    return () => {
      const current = this.orderSubscribers.get(orderId)
      if (current === undefined) return
      current.delete(listener)
      if (current.size === 0) {
        this.orderSubscribers.delete(orderId)
        this.pendingConnectRefreshes.delete(orderId)
        const state = this.refreshStates.get(orderId)
        if (state !== undefined && state.inFlight === null) {
          this.refreshStates.delete(orderId)
        }
      }
      this.maybeIdle()
    }
  }

  /**
   * Queues a one-shot catch-up read once LISTEN transitions to healthy,
   * closing the window between an initial DB snapshot and cold-start LISTEN setup.
   */
  scheduleConnectCatchUp(orderId: string): void {
    if (!this.orderSubscribers.has(orderId)) return
    if (this.health === "healthy") {
      void this.refreshOrder(orderId)
      return
    }
    this.pendingConnectRefreshes.add(orderId)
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

  /**
   * Coalesces concurrent reads for `orderId` into a single in-flight fetch.
   * If another refresh is requested while one is in flight, marks `pendingRerun`
   * so one follow-up read runs sequentially after the current fetch finishes.
   */
  refreshOrder(orderId: string): Promise<void> {
    const listeners = this.orderSubscribers.get(orderId)
    if (listeners === undefined || listeners.size === 0) {
      return Promise.resolve()
    }
    let state = this.refreshStates.get(orderId)
    if (state === undefined) {
      state = { inFlight: null, pendingRerun: false }
      this.refreshStates.set(orderId, state)
    }
    if (state.inFlight !== null) {
      state.pendingRerun = true
      return state.inFlight
    }

    const run = async (): Promise<void> => {
      try {
        do {
          state.pendingRerun = false
          const currentListeners = this.orderSubscribers.get(orderId)
          if (currentListeners === undefined || currentListeners.size === 0) {
            break
          }
          try {
            const latest = await this.fetchOrderFn(orderId)
            if (latest !== null) {
              const activeListeners = this.orderSubscribers.get(orderId)
              if (activeListeners !== undefined) {
                for (const listener of [...activeListeners]) {
                  try {
                    listener(latest)
                  } catch {
                    // Isolate faulty subscriber so other viewers keep receiving updates.
                  }
                }
              }
            }
          } catch {
            // Ignore transient DB read blips; next event or degraded poll recovers.
          }
        } while (
          state.pendingRerun &&
          (this.orderSubscribers.get(orderId)?.size ?? 0) > 0
        )
      } finally {
        state.inFlight = null
        state.pendingRerun = false
        if (!this.orderSubscribers.has(orderId)) {
          this.refreshStates.delete(orderId)
        }
      }
    }

    state.inFlight = run()
    return state.inFlight
  }

  async close(): Promise<void> {
    this.eventSubscribers.clear()
    this.orderSubscribers.clear()
    await this.teardownToIdle()
  }

  private ensureActive(): void {
    if (
      this.connection !== null ||
      this.connecting !== null ||
      this.reconnectTimer !== null
    ) {
      return
    }
    if (this.health === "idle") {
      this.health = "connecting"
    }
    void this.connect()
  }

  private maybeIdle(): void {
    if (this.hasSubscribers()) return
    void this.teardownToIdle()
  }

  private async teardownToIdle(): Promise<void> {
    this.connectionEpoch += 1
    this.clearReconnectTimer()
    this.stopFallbackPolling()
    this.reconnectAttempt = 0
    this.needsCatchUp = false
    this.pendingConnectRefreshes.clear()
    this.health = "idle"
    const conn = this.connection
    this.connection = null
    if (conn !== null) {
      await conn.close().catch(() => undefined)
    }
  }

  private async connect(): Promise<void> {
    if (this.connection !== null || this.connecting !== null) return
    if (!this.hasSubscribers()) {
      this.health = "idle"
      return
    }

    const databaseUrl = this.getDatabaseUrl()?.trim()
    if (!databaseUrl) {
      this.enterDegraded(false)
      return
    }

    const epoch = ++this.connectionEpoch
    this.clearReconnectTimer()

    const connectPromise: Promise<void> = this.listenFn(
      databaseUrl,
      (event) => {
        if (epoch !== this.connectionEpoch) return
        this.handleOrderEvent(event)
      },
      {
        onConnect: () => {
          if (epoch !== this.connectionEpoch || !this.hasSubscribers()) return
          this.reconnectAttempt = 0
          this.stopFallbackPolling()
          this.health = "healthy"
        },
        onDisconnect: () => {
          if (epoch !== this.connectionEpoch) return
          this.handleDisconnect(epoch)
        },
      }
    )
      .then((conn) => {
        if (epoch !== this.connectionEpoch || !this.hasSubscribers()) {
          void conn.close().catch(() => undefined)
          return
        }
        const shouldCatchUp = this.needsCatchUp
        this.connection = conn
        this.reconnectAttempt = 0
        this.needsCatchUp = false
        this.stopFallbackPolling()
        this.health = "healthy"
        if (shouldCatchUp) {
          this.pendingConnectRefreshes.clear()
          this.runCatchUpReads()
        } else if (this.pendingConnectRefreshes.size > 0) {
          const queued = [...this.pendingConnectRefreshes]
          this.pendingConnectRefreshes.clear()
          for (const orderId of queued) {
            if (this.orderSubscribers.has(orderId)) {
              void this.refreshOrder(orderId)
            }
          }
        }
      })
      .catch(() => {
        if (epoch !== this.connectionEpoch) return
        this.connection = null
        if (!this.hasSubscribers()) {
          this.health = "idle"
          return
        }
        this.enterDegraded(true)
      })
      .finally(() => {
        if (this.connecting === connectPromise) {
          this.connecting = null
        }
        if (
          this.hasSubscribers() &&
          this.connection === null &&
          this.reconnectTimer === null &&
          this.connecting === null
        ) {
          this.ensureActive()
        }
      })

    this.connecting = connectPromise
    await connectPromise
  }

  private handleOrderEvent(event: OrderEvent): void {
    const eventListeners = this.eventSubscribers.get(event.orderId)
    if (eventListeners !== undefined) {
      for (const listener of [...eventListeners]) {
        try {
          listener(event)
        } catch {
          // Isolate faulty event listener.
        }
      }
    }
    if (this.orderSubscribers.has(event.orderId)) {
      void this.refreshOrder(event.orderId)
    }
  }

  private handleDisconnect(epoch: number): void {
    if (epoch !== this.connectionEpoch) return
    const conn = this.connection
    this.connection = null
    if (conn !== null) {
      void conn.close().catch(() => undefined)
    }
    if (!this.hasSubscribers()) {
      void this.teardownToIdle()
      return
    }
    this.enterDegraded(true)
  }

  private enterDegraded(scheduleRetry: boolean): void {
    this.health = "degraded"
    this.needsCatchUp = true
    this.startFallbackPolling()
    if (scheduleRetry) {
      this.scheduleReconnect()
    }
  }

  private runCatchUpReads(): void {
    for (const orderId of this.orderSubscribers.keys()) {
      void this.refreshOrder(orderId)
    }
  }

  private startFallbackPolling(): void {
    if (this.fallbackPollTimer !== null) return
    this.fallbackPollTimer = setInterval(() => {
      if (this.health !== "degraded" || !this.hasSubscribers()) {
        this.stopFallbackPolling()
        return
      }
      for (const orderId of this.orderSubscribers.keys()) {
        void this.refreshOrder(orderId)
      }
    }, this.fallbackPollMs)
  }

  private stopFallbackPolling(): void {
    if (this.fallbackPollTimer !== null) {
      clearInterval(this.fallbackPollTimer)
      this.fallbackPollTimer = null
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null || !this.hasSubscribers()) return
    const exponent = Math.min(this.reconnectAttempt, 16)
    const delayMs = Math.min(
      this.maxReconnectDelayMs,
      this.baseReconnectDelayMs * 2 ** exponent
    )
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (!this.hasSubscribers()) {
        void this.teardownToIdle()
        return
      }
      void this.connect()
    }, delayMs)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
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
