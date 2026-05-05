import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    basicSsl(),
  ],
  server: {
    port: 5173,
    proxy: {
      // Forward all /api calls to the Spring Boot backend
      '/api': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
      },
      // STOMP / SockJS endpoint
      '/ws': {
        target: 'http://localhost:8082',
        changeOrigin: true,
        secure: false,
        ws: true,
      },
    },
  },
})
