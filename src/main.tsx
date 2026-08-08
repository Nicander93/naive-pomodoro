import React from 'react'
import ReactDOM from 'react-dom/client'
import { AppEntry } from './app/AppEntry'
import './shared/styles/tokens.css'
import './shared/styles/base.css'
import './shared/styles/layout.css'
import { applyPlatformClass } from './shared/platform'

applyPlatformClass()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppEntry />
  </React.StrictMode>,
)
