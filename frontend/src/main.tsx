import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { ThemeProvider } from './lib/theme'
import ErrorBoundary from './components/ErrorBoundary'
import App from './App.tsx'

// Electron desktop shell: enables the macOS-style rounded window styles.
if ((window as any).desktop) document.documentElement.classList.add("electron");

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary scope="app" fullScreen>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
)