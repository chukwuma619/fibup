import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: [
    "@workspace/db",
    "@workspace/fiber",
    "@workspace/pricing",
    "@workspace/providers",
  ],
  serverExternalPackages: ["postgres"],
  async headers() {
    return [
      {
        source: "/api/orders/:path*/stream",
        headers: [
          {
            key: "X-Accel-Buffering",
            value: "no",
          },
        ],
      },
    ]
  },
}

export default nextConfig
