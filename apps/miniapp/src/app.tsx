import { useLaunch } from '@tarojs/taro'
import { setupPlatform } from './platform'
import './app.scss'

function App({ children }: { children: React.ReactNode }) {
  useLaunch(() => {
    setupPlatform()
    console.log('[YOU账] App launched, platform ports injected.')
  })

  return children
}

export default App
