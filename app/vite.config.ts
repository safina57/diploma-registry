import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { parseEnv } from "node:util"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The browser calls /rpc/<network>/<node>. Vite passes the call to that Geth node, so the nodes
// do not have to accept requests from web pages (CORS).
const proxy = Object.fromEntries(
  ["clique", "pow"].flatMap((network) => {
    const settings = parseEnv(readFileSync(resolve(import.meta.dirname, `../network/${network}/settings.env`), "utf8"))
    const node = (name: string, port?: string) => [
      `/rpc/${network}/${name}`,
      { target: `http://127.0.0.1:${port}`, rewrite: () => "/" },
    ]
    return [node("university", settings.RPC_UNIVERSITY), node("verifier", settings.RPC_VERIFIER)]
  })
)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "./src") } },
  server: {
    // Only these folders are readable: network/secrets must never be served.
    fs: { allow: [".", "../blockchain/deployments"] },
    proxy,
  },
})
