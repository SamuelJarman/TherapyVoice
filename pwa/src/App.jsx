import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { isLoggedIn } from './auth'
import BottomNav from './components/BottomNav'
import Home from './pages/Home'
import Login from './pages/Login'
import Record from './pages/Record'
import RecordPicker from './pages/RecordPicker'
import Note from './pages/Note'
import Profile from './pages/Profile'
import Settings from './pages/Settings'

function Protected({ children }) {
  return isLoggedIn() ? children : <Navigate to="/login" replace />
}

export default function App() {
  const location = useLocation()
  const showNav = isLoggedIn() && location.pathname !== '/login'

  return (
    <>
      {/* key on pathname re-mounts pages so the CSS fade-in plays per navigation */}
      <Routes key={location.pathname}>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={<Protected><Home /></Protected>} />
        <Route path="/record" element={<Protected><RecordPicker /></Protected>} />
        <Route path="/record/:appointmentId" element={<Protected><Record /></Protected>} />
        <Route path="/note/:appointmentId" element={<Protected><Note /></Protected>} />
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="/settings" element={<Protected><Settings /></Protected>} />
      </Routes>
      {showNav && <BottomNav />}
    </>
  )
}
