import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // No computador, repassa as chamadas do navegador para a API. Na Vercel, quem faz isso é o vercel.json.
  async rewrites() {
    if (process.env.VERCEL) return []
    const api = process.env.BACKEND_INTERNAL_URL ?? "http://127.0.0.1:8000"
    return [{ source: "/api/v1/:caminho*", destination: `${api}/api/v1/:caminho*` }]
  },
}

export default nextConfig
