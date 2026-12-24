import { Suspense, lazy, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar.jsx'

const HomePage = lazy(() => import('./home/HomePage.jsx'))
const ExplorerPage = lazy(() => import('./explorer/ExplorerPage.jsx'))

export default function App() {
  const { pathname } = useLocation()
  const page = pathname.split('/')[1]
  useEffect(() => { scrollTo(0, 0) }, [page])
  return (
    <>
      <Navbar />
      <Suspense fallback={<div className="loading" role="status">Loading the map</div>}>
        <Routes>
          <Route path="/explorer/:spotId?" element={<ExplorerPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </Suspense>
    </>
  )
}
