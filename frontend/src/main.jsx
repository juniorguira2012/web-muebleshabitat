import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Admin from './App.jsx'
import Storefront from './Storefront.jsx'

const isAdminRoute = /^\/admin(?:\/|$)/.test(window.location.pathname)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdminRoute ? <Admin /> : <Storefront />}
  </StrictMode>,
)
