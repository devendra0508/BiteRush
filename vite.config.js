import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `host: true` lets you open the app on your PHONE over the same wifi,
    // using the "Network" address that `npm run dev` prints out.
    host: true,
  },
})
