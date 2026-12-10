import { cpSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const pdfData = ['cmaps', 'standard_fonts', 'wasm', 'iccs']

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'local-pdf-assets',
      buildStart() {
        const target = resolve('public/pdfjs')
        mkdirSync(target, { recursive: true })
        for (const folder of pdfData) {
          cpSync(resolve('node_modules/pdfjs-dist', folder), resolve(target, folder), { recursive: true })
        }
      },
    },
  ],
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:8765' },
  },
})
