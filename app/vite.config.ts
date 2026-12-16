import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The browser calls /rpc/<network>/<node>. Vite passes the call to that Geth node, so the nodes
// do not have to accept requests from web pages (CORS).
const ports = {
  "clique/university": 8645,
  "clique/verifier": 8647,
  "pow/university": 8545,
  "pow/verifier": 8547,
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "./src") } },
  server: {
    // Only these folders are readable: network/secrets must never be served.
    fs: { allow: [".", "../blockchain/deployments"] },
    proxy: Object.fromEntries(
      Object.entries(ports).map(([name, port]) => [
        `/rpc/${name}`,
        { target: `http://127.0.0.1:${port}`, rewrite: () => "/" },
      ])
    ),
  },
})
