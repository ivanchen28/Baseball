import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative asset paths, so the build works at https://<user>.github.io/<any-repo-name>/
  base: './',
  plugins: [react()],
})
