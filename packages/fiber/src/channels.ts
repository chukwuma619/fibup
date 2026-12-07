import { FiberRpcError } from "./errors.ts"
import { parseFiberHex } from "./hex.ts"

export type FiberChannel = {
  channelId: string
  pubkey: string
  stateName: string
  enabled: boolean
  localBalance: bigint
  remoteBalance: bigint
  udtTypeScript: Record<string, unknown> | null
}

export type InboundLiquiditySummary = {
  maxInbound: bigint
  totalInbound: bigint
  totalOutbound: bigint
  readyChannels: number
}

export function isChannelReady(stateName: string): boolean {
  return stateName === "CHANNEL_READY" || stateName === "ChannelReady"
}

export function readChannelList(value: unknown): FiberChannel[] {
  const record = requireRecord(value, "list_channels")
  if (!Array.isArray(record.channels)) {
    throw new FiberRpcError(
      "list_channels response is missing channels",
      -1,
      "list_channels"
    )
  }
  return record.channels.map(readChannel)
}

export function summarizeInboundLiquidity(
  channels: readonly FiberChannel[],
  options: { udtCodeHash?: string | null } = {}
): InboundLiquiditySummary {
  const udtCodeHash = options.udtCodeHash ?? null
  let maxInbound = 0n
  let totalInbound = 0n
  let totalOutbound = 0n
  let readyChannels = 0

  for (const channel of channels) {
    if (!isChannelReady(channel.stateName) || !channel.enabled) continue
    if (!matchesAsset(channel.udtTypeScript, udtCodeHash)) continue
    readyChannels += 1
    totalInbound += channel.remoteBalance
    totalOutbound += channel.localBalance
    if (channel.remoteBalance > maxInbound) {
      maxInbound = channel.remoteBalance
    }
  }

  return {
    maxInbound,
    totalInbound,
    totalOutbound,
    readyChannels,
  }
}

function matchesAsset(
  udtTypeScript: Record<string, unknown> | null,
  udtCodeHash: string | null
): boolean {
  if (udtCodeHash === null) {
    return udtTypeScript === null
  }
  if (udtTypeScript === null) return false
  return (
    typeof udtTypeScript.code_hash === "string" &&
    udtTypeScript.code_hash.toLowerCase() === udtCodeHash.toLowerCase()
  )
}

function readChannel(value: unknown): FiberChannel {
  const record = requireRecord(value, "list_channels")
  const channelId = requireNonEmptyString(
    record.channel_id,
    "channel is missing channel_id"
  )
  const pubkey = requireNonEmptyString(
    record.pubkey,
    "channel is missing pubkey"
  )
  const state = requireRecord(record.state, "list_channels")
  const stateName = requireNonEmptyString(
    state.state_name,
    "channel state is missing state_name"
  )
  const enabled = typeof record.enabled === "boolean" ? record.enabled : true
  const localBalance = readHexAmount(
    record.local_balance,
    "channel local_balance must be a Fiber hex integer"
  )
  const remoteBalance = readHexAmount(
    record.remote_balance,
    "channel remote_balance must be a Fiber hex integer"
  )
  const rawUdt = record.funding_udt_type_script ?? record.udt_type_script
  let udtTypeScript: Record<string, unknown> | null = null
  if (rawUdt !== undefined && rawUdt !== null) {
    udtTypeScript = requireRecord(rawUdt, "list_channels")
  }

  return {
    channelId,
    pubkey,
    stateName,
    enabled,
    localBalance,
    remoteBalance,
    udtTypeScript,
  }
}

function readHexAmount(value: unknown, message: string): bigint {
  if (typeof value !== "string") {
    throw new FiberRpcError(message, -1, "list_channels")
  }
  try {
    return parseFiberHex(value)
  } catch (error) {
    throw new FiberRpcError(
      error instanceof Error ? error.message : message,
      -1,
      "list_channels"
    )
  }
}

function requireNonEmptyString(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new FiberRpcError(message, -1, "list_channels")
  }
  return value.trim()
}

function requireRecord(
  value: unknown,
  method: string
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new FiberRpcError("Fiber RPC response was not an object", -1, method)
  }
  return value as Record<string, unknown>
}
