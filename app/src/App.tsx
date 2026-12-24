import {lazy, Suspense} from 'react'
import {BrowserRouter, NavLink, Route, Routes} from 'react-router-dom'
import Assistant from './components/Assistant'
import {TripProvider} from './data/TripContext'
import Home from './pages/Home'
import {ShareProvider} from './data/ShareContext'

const Admin = lazy(() => import('./pages/admin/Admin'))
const MapPage = lazy(() => import('./pages/map/MapPage'))
const Me = lazy(() => import('./pages/me/Me'))

export default function App() {
  return (
    <BrowserRouter>
      <TripProvider>
      <ShareProvider>
        <nav className="top" aria-label="ניווט ראשי">
          <NavLink to="/" end>ראשי</NavLink>
          <a href="/#plan">תוכנית</a>
          <a href="/#weather">מזג אוויר</a>
          <NavLink to="/map">מפה</NavLink>
          <NavLink className="me" to="/me">אזור אישי</NavLink>
        </nav>
        <main>
          <Suspense fallback={<p style={{textAlign: 'center', marginTop: 60}}>טוען...</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/me" element={<Me />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="*" element={<Home />} />
          </Routes>
          </Suspense>
        </main>
        <footer>ואל טורנס 2027 · 7–14 בינואר</footer>
        <Assistant />
      </ShareProvider>
      </TripProvider>
    </BrowserRouter>
  )
}
