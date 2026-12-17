import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => mode === 'content' ? {
  plugins: [vue()],
  // lib(IIFE) 모드는 process.env.NODE_ENV를 치환하지 않아 Vue가 페이지에서 오류를 낸다
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/index.js'),
      name: 'ScreenMateContent',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
  },
} : {
  plugins: [vue()],
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: {
        offscreen: resolve(import.meta.dirname, 'src/offscreen/index.html'),
        microphone: resolve(import.meta.dirname, 'src/offscreen/microphone.html'),
        background: resolve(import.meta.dirname, 'src/background/index.js'),
      },
      output: { entryFileNames: '[name].js' },
    },
  },
})
