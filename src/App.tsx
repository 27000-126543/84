import { useEffect } from 'react'
import { BrowserRouter as Router, useRoutes } from 'react-router-dom'
import { routeObjects } from './routes'
import { useAuthStore, useAppStore } from './store'
import { websocketService } from './services/websocket'
import Loading from './components/Loading'

function RoutesRenderer() {
  const element = useRoutes(routeObjects)
  return element
}

function AppContent() {
  const checkAuth = useAuthStore((state) => state.checkAuth)
  const isLoading = useAuthStore((state) => state.isLoading)
  const theme = useAppStore((state) => state.theme)

  useEffect(() => {
    checkAuth()
  }, [checkAuth])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    websocketService.connect()
    
    return () => {
      websocketService.disconnect()
    }
  }, [])

  if (isLoading) {
    return <Loading fullscreen text="系统加载中..." />
  }

  return <RoutesRenderer />
}

export default function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  )
}
