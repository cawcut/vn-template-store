import { translate as tr, useT } from './i18n/runtime'
import './style/fonts.css'
import './style/admin-token.css'
import './tokens.css'
import './style/modal-motion.css'
import './style/normalize.css'
import './style/reset.css'

import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'

import App from './App'
import { ToastViewport } from './components/Toast'
import './index.css'

const container = document.getElementById('root')
if (!container) throw new Error(tr('common.feedback.rootElementNotFound'))

const content = (
  <StrictMode>
    <App />
    <ToastViewport />
  </StrictMode>
)
if (document.getElementById('showcase-data')) hydrateRoot(container, content)
else createRoot(container).render(content)
