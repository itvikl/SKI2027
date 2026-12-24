import {BrowserRouter, NavLink, Route, Routes} from 'react-router-dom'
import Assistant from './components/Assistant'
import {TripProvider} from './data/TripContext'
import Home from './pages/Home'
import Legacy from './pages/Legacy'
import Me from './pages/me/Me'
import {ShareProvider} from './data/ShareContext'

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
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/map" element={<Legacy title="מפת המסלולים" href="/index.html#map" />} />
            <Route path="/me" element={<Me />} />
            <Route path="/admin" element={<Legacy title="ניהול" href="/admin.html" />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </main>
        <footer>ואל טורנס 2027 · 7–14 בינואר</footer>
        <Assistant />
      </ShareProvider>
      </TripProvider>
    </BrowserRouter>
  )
}
