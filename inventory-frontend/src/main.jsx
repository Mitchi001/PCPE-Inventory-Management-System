import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import PageErrorBoundary from './PageErrorBoundary.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PageErrorBoundary><App /></PageErrorBoundary>
  </StrictMode>,
)
