import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Semantic UI's site sheet imports Lato from Google even when all font families
// are overridden. Retain its rules and remove only that unused, pinned import.
function localBrandFonts(): Plugin {
  return {
    name: 'fairprice-local-brand-fonts',
    enforce: 'pre',
    transform(code, id) {
      const path = id.replaceAll('\\', '/').split('?')[0]
      if (!path.endsWith('/semantic-ui-css/components/site.css')) return null
      const next = code.replace(/@import\s+url\(['"]https:\/\/fonts\.googleapis\.com\/css\?family=Lato:[^'"]+['"]\)\s*;/, '')
      return next === code ? null : { code: next, map: null }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [localBrandFonts(), react()],
})
