import type {
  CancelInvoiceParams,
  GetInvoiceParams,
  GetInvoiceResult,
  InvoiceResult,
  NewInvoiceParams,
  SettleInvoiceParams,
} from "./types.js"

type JsonRpcErrorBody = {
  code?: number
  message?: string
  data?: unknown
}

type JsonRpcResponse<T> = {
  result?: T
  error?: JsonRpcErrorBody
}

export class FiberRpcError extends Error {
  constructor(
    message: string,
    readonly code?: number
  ) {
    super(message)
    this.name = "FiberRpcError"
  }
}

export class FiberClient {
  constructor(readonly url: string) {}

  async call<T>(method: string, params: unknown[] = []): Promise<T> {
    let response: Response
    try {
      response = await fetch(this.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params,
        }),
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new FiberRpcError(`Request to ${this.url} failed: ${message}`)
    }

    const text = await response.text()
    if (!response.ok) {
      throw new FiberRpcError(
        `HTTP ${response.status} calling ${method}: ${text.slice(0, 500)}`
      )
    }

    let body: JsonRpcResponse<T>
    try {
      body = JSON.parse(text) as JsonRpcResponse<T>
    } catch {
      throw new FiberRpcError(
        `JSON-RPC response for ${method} was not JSON: ${text.slice(0, 500)}`
      )
    }

    if (body.error) {
      throw new FiberRpcError(formatRpcError(body.error), body.error.code)
    }
    if (!("result" in body)) {
      throw new FiberRpcError(`JSON-RPC response for ${method} missing result`)
    }
    return body.result as T
  }

  nodeInfo(): Promise<unknown> {
    return this.call("node_info", [])
  }

  newInvoice(params: NewInvoiceParams): Promise<InvoiceResult> {
    return this.call("new_invoice", [params])
  }

  getInvoice(params: GetInvoiceParams): Promise<GetInvoiceResult> {
    return this.call("get_invoice", [params])
  }

  settleInvoice(
    params: SettleInvoiceParams
  ): Promise<Record<string, never> | null> {
    return this.call("settle_invoice", [params])
  }

  cancelInvoice(params: CancelInvoiceParams): Promise<GetInvoiceResult> {
    return this.call("cancel_invoice", [params])
  }
}

function formatRpcError(error: JsonRpcErrorBody): string {
  const message = error.message ?? "JSON-RPC error"
  if (error.data === undefined) return message
  const data =
    typeof error.data === "string" ? error.data : JSON.stringify(error.data)
  return `${message}: ${data}`
}
