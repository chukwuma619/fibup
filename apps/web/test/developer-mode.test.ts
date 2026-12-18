import { afterEach, beforeEach, describe, expect, test } from "bun:test"

import {
  DEVELOPER_MODE_STORAGE_KEY,
  getDeveloperModeServerSnapshot,
  parseDevQueryParam,
  readDeveloperModeSnapshot,
  subscribeDeveloperMode,
  writeDeveloperMode,
} from "@/lib/developer-mode"

type MockStorage = {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

function createMockWindow() {
  const store = new Map<string, string>()
  const storageListeners = new Set<(event: StorageEvent) => void>()

  const localStorage: MockStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }

  return {
    store,
    storageListeners,
    window: {
      localStorage,
      addEventListener: (
        type: string,
        listener: (event: StorageEvent) => void
      ) => {
        if (type === "storage") storageListeners.add(listener)
      },
      removeEventListener: (
        type: string,
        listener: (event: StorageEvent) => void
      ) => {
        if (type === "storage") storageListeners.delete(listener)
      },
    },
  }
}

const originalWindow = (globalThis as { window?: unknown }).window

describe("developer mode store and query parsing", () => {
  beforeEach(() => {
    const mockWin = createMockWindow()
    ;(globalThis as { window?: unknown }).window = mockWin.window
    writeDeveloperMode(false)
  })

  afterEach(() => {
    writeDeveloperMode(false)
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
  })

  test("server snapshot always defaults to false for hydration safety", () => {
    writeDeveloperMode(true)
    expect(getDeveloperModeServerSnapshot()).toBe(false)
  })

  test("persists enabled state in localStorage and notifies subscribers", () => {
    let notifications = 0
    const unsubscribe = subscribeDeveloperMode(() => {
      notifications += 1
    })

    expect(readDeveloperModeSnapshot()).toBe(false)

    writeDeveloperMode(true)
    expect(readDeveloperModeSnapshot()).toBe(true)
    expect(window.localStorage.getItem(DEVELOPER_MODE_STORAGE_KEY)).toBe("1")
    expect(notifications).toBe(1)

    writeDeveloperMode(false)
    expect(readDeveloperModeSnapshot()).toBe(false)
    expect(window.localStorage.getItem(DEVELOPER_MODE_STORAGE_KEY)).toBeNull()
    expect(notifications).toBe(2)

    unsubscribe()
  })

  test("parseDevQueryParam handles ?dev=1, ?dev=0, and unrelated queries", () => {
    expect(parseDevQueryParam("?dev=1")).toBe(true)
    expect(parseDevQueryParam("?amount=1000&dev=1")).toBe(true)
    expect(parseDevQueryParam("?dev=0")).toBe(false)
    expect(parseDevQueryParam("?amount=1000")).toBeNull()
    expect(parseDevQueryParam("")).toBeNull()
  })

  test("falls back to in-memory state when localStorage throws", () => {
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: () => {
          throw new Error("SecurityError")
        },
        setItem: () => {
          throw new Error("SecurityError")
        },
        removeItem: () => {
          throw new Error("SecurityError")
        },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    }

    writeDeveloperMode(true)
    expect(readDeveloperModeSnapshot()).toBe(true)

    writeDeveloperMode(false)
    expect(readDeveloperModeSnapshot()).toBe(false)
  })
})
