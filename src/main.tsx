import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'semantic-ui-css/components/reset.css'
import 'semantic-ui-css/components/site.css'
import 'semantic-ui-css/components/button.css'
import 'semantic-ui-css/components/card.css'
import 'semantic-ui-css/components/checkbox.css'
import 'semantic-ui-css/components/form.css'
import 'semantic-ui-css/components/grid.css'
import 'semantic-ui-css/components/header.css'
import 'semantic-ui-css/components/icon.css'
import 'semantic-ui-css/components/input.css'
import 'semantic-ui-css/components/loader.css'
import 'semantic-ui-css/components/message.css'
import 'semantic-ui-css/components/segment.css'
import 'semantic-ui-css/components/statistic.css'
import 'semantic-ui-css/components/table.css'
import App from './App.tsx'
import faviconUrl from './assets/logo.svg'

const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
if (favicon) favicon.href = faviconUrl
document.title = 'FairPrice Restaurant OS'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
