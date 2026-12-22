import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Vite 与 Vitest 共用配置
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // 将 @ 指向 src，与 tsconfig 中的 paths 保持一致
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // 仅收集纯逻辑单元测试，运行在 Node 环境
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
