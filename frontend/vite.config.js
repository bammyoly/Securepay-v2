import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'

export default defineConfig({
  plugins: [
    wasm(),
    topLevelAwait(),
    react(),
    tailwindcss(),
  ],

  optimizeDeps: {
    // cofhejs must load natively (WASM) — keep excluded
    exclude: ["cofhejs"],
    include: [
      // FHE / crypto
      "tweetnacl",
      "ethers-v5 > ethers",

      // React — CJS, needs named-export synthesis for wagmi
      "react",
      "react-dom",
      "react/jsx-runtime",

      // wagmi's CJS dependencies that Rollup can't resolve named exports from
      "eventemitter3",
      "cookie",
      "use-sync-external-store",
      "use-sync-external-store/shim",
      "use-sync-external-store/shim/with-selector",

      // Other common wagmi/viem transitive CJS deps
      "zustand",
      "zustand/middleware",
      "immer",
    ],
    esbuildOptions: {
      target: "esnext",
    },
  },

  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
    fs: {
      allow: [".."],
    },
  },

  build: {
    target: "esnext",
    rollupOptions: {
      external: [],
      output: {
        // Prevent Rollup from trying to tree-shake CJS modules
        // that don't have proper ESM export maps
        manualChunks(id) {
          if (id.includes('node_modules')) {
            // Bundle all wagmi/viem/rainbow deps together
            if (
              id.includes('wagmi') ||
              id.includes('@wagmi') ||
              id.includes('viem') ||
              id.includes('@rainbow-me')
            ) {
              return 'web3-vendor'
            }
            // Bundle React ecosystem together
            if (
              id.includes('react') ||
              id.includes('use-sync-external-store') ||
              id.includes('scheduler')
            ) {
              return 'react-vendor'
            }
          }
        },
      },
    },
    commonjsOptions: {
      // Catch-all: transform any CJS package that ends up in the build
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
  },
})