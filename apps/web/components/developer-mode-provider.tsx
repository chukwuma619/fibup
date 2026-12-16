"use client"

import * as React from "react"
import { TerminalIcon } from "lucide-react"

import {
  getDeveloperModeServerSnapshot,
  parseDevQueryParam,
  readDeveloperModeSnapshot,
  subscribeDeveloperMode,
  writeDeveloperMode,
} from "@/lib/developer-mode"
import { cn } from "@/lib/utils"

type DeveloperModeContextValue = {
  enabled: boolean
  setEnabled: (next: boolean) => void
  toggle: () => void
}

const DEFAULT_VALUE: DeveloperModeContextValue = {
  enabled: false,
  setEnabled: () => {},
  toggle: () => {},
}

const DeveloperModeContext =
  React.createContext<DeveloperModeContextValue>(DEFAULT_VALUE)

export function DeveloperModeProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const enabled = React.useSyncExternalStore(
    subscribeDeveloperMode,
    readDeveloperModeSnapshot,
    getDeveloperModeServerSnapshot
  )

  React.useEffect(() => {
    const queryOverride = parseDevQueryParam(window.location.search)
    if (queryOverride !== null) {
      writeDeveloperMode(queryOverride)
    }
  }, [])

  const setEnabled = React.useCallback((next: boolean) => {
    writeDeveloperMode(next)
  }, [])

  const toggle = React.useCallback(() => {
    writeDeveloperMode(!readDeveloperModeSnapshot())
  }, [])

  const value = React.useMemo<DeveloperModeContextValue>(
    () => ({ enabled, setEnabled, toggle }),
    [enabled, setEnabled, toggle]
  )

  return (
    <DeveloperModeContext.Provider value={value}>
      {children}
    </DeveloperModeContext.Provider>
  )
}

export function useDeveloperMode(): DeveloperModeContextValue {
  return React.useContext(DeveloperModeContext)
}

export function DeveloperModeFooterToggle({
  className,
}: {
  className?: string
}) {
  const { enabled, toggle } = useDeveloperMode()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={toggle}
      className={cn(
        "inline-flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground",
        className
      )}
    >
      <TerminalIcon className="size-3.5" />
      <span>Developer Mode: {enabled ? "On" : "Off"}</span>
    </button>
  )
}
