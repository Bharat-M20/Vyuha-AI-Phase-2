import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: { proxy: { "/api": "http://127.0.0.1:5000", "/socket.io": {target:"http://127.0.0.1:5000",ws:true} } },
  plugins: [
    react(),
    tailwindcss(),
  ],
})
