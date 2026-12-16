export const DEVELOPER_MODE_STORAGE_KEY = "fibup:developer-mode"

const listeners = new Set<() => void>()
let fallbackEnabled = false

function notifyListeners() {
  for (const listener of listeners) {
    listener()
  }
}

export function readDeveloperModeSnapshot(): boolean {
  if (typeof window === "undefined") return false
  try {
    const stored = window.localStorage.getItem(DEVELOPER_MODE_STORAGE_KEY)
    if (stored === "1") return true
    if (stored === "0") return false
  } catch {
    return fallbackEnabled
  }
  return fallbackEnabled
}

export function writeDeveloperMode(next: boolean): void {
  fallbackEnabled = next
  if (typeof window !== "undefined") {
    try {
      if (next) {
        window.localStorage.setItem(DEVELOPER_MODE_STORAGE_KEY, "1")
      } else {
        window.localStorage.removeItem(DEVELOPER_MODE_STORAGE_KEY)
      }
    } catch {
      // Storage unavailable; keep in-memory state.
    }
  }
  notifyListeners()
}

export function subscribeDeveloperMode(listener: () => void): () => void {
  listeners.add(listener)
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener)
    }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DEVELOPER_MODE_STORAGE_KEY) {
      fallbackEnabled = readDeveloperModeSnapshot()
      listener()
    }
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", onStorage)
  }
}

export function getDeveloperModeServerSnapshot(): boolean {
  return false
}

export function parseDevQueryParam(search: string): boolean | null {
  const params = new URLSearchParams(search)
  const dev = params.get("dev")
  if (dev === "1") return true
  if (dev === "0") return false
  return null
}
