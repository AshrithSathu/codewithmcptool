import { tanstackRouter } from '@tanstack/router-plugin/vite'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const backendEnvDir = fileURLToPath(new URL('../../packages/backend', import.meta.url))

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const backendEnv = loadEnv(mode, backendEnvDir, '')

  return {
    envDir: backendEnvDir,
    define: {
      'import.meta.env.VITE_CONVEX_URL': JSON.stringify(
        process.env.VITE_CONVEX_URL ??
          backendEnv.VITE_CONVEX_URL ??
          process.env.CONVEX_URL ??
          backendEnv.CONVEX_URL ??
          '',
      ),
    },
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
      }),
      react(),
      tailwindcss(),
    ],
  }
})
