"use client"

import * as React from "react"

import { DeveloperModeProvider } from "@/components/developer-mode-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/toast"

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <DeveloperModeProvider>
        <Toaster>{children}</Toaster>
      </DeveloperModeProvider>
    </ThemeProvider>
  )
}
