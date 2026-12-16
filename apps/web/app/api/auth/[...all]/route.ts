import { toNextJsHandler } from "better-auth/next-js"

import { getAuth } from "@/lib/auth"

let handler: ReturnType<typeof toNextJsHandler> | null = null

function getHandler(): ReturnType<typeof toNextJsHandler> {
  if (handler === null) {
    handler = toNextJsHandler(getAuth())
  }
  return handler
}

export async function GET(request: Request): Promise<Response> {
  return getHandler().GET(request)
}

export async function POST(request: Request): Promise<Response> {
  return getHandler().POST(request)
}
