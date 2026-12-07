export class FiberRpcError extends Error {
  readonly code: number
  readonly method: string

  constructor(message: string, code: number, method: string) {
    super(message)
    this.name = "FiberRpcError"
    this.code = code
    this.method = method
  }
}
