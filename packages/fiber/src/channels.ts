import { FiberRpcError } from "./errors.ts"
import { readHexAmount, requireRecord } from "./parse.ts"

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

export type UdtTypeScriptFilter = {
  code_hash: string
  hash_type?: string
  args?: string
}

export function summarizeInboundLiquidity(
  channels: readonly FiberChannel[],
  options: {
    udtCodeHash?: string | null
    udtTypeScript?: UdtTypeScriptFilter | null
  } = {}
): InboundLiquiditySummary {
  const udtFilter: UdtTypeScriptFilter | null =
    options.udtTypeScript !== undefined
      ? options.udtTypeScript
      : options.udtCodeHash
        ? { code_hash: options.udtCodeHash }
        : null
  let maxInbound = 0n
  let totalInbound = 0n
  let totalOutbound = 0n
  let readyChannels = 0

  for (const channel of channels) {
    if (!isChannelReady(channel.stateName) || !channel.enabled) continue
    if (!matchesAsset(channel.udtTypeScript, udtFilter)) continue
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
  udtFilter: UdtTypeScriptFilter | null
): boolean {
  if (udtFilter === null) {
    return udtTypeScript === null
  }
  if (udtTypeScript === null) return false
  if (
    typeof udtTypeScript.code_hash !== "string" ||
    udtTypeScript.code_hash.toLowerCase() !== udtFilter.code_hash.toLowerCase()
  ) {
    return false
  }
  if (
    udtFilter.hash_type !== undefined &&
    (typeof udtTypeScript.hash_type !== "string" ||
      udtTypeScript.hash_type.toLowerCase() !==
        udtFilter.hash_type.toLowerCase())
  ) {
    return false
  }
  if (
    udtFilter.args !== undefined &&
    (typeof udtTypeScript.args !== "string" ||
      udtTypeScript.args.toLowerCase() !== udtFilter.args.toLowerCase())
  ) {
    return false
  }
  return true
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
  const enabled = record.enabled === true
  const localBalance = readHexAmount(
    record.local_balance,
    "list_channels",
    "channel local_balance must be a Fiber hex integer"
  )
  const remoteBalance = readHexAmount(
    record.remote_balance,
    "list_channels",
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

function requireNonEmptyString(value: unknown, message: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new FiberRpcError(message, -1, "list_channels")
  }
  return value.trim()
}
