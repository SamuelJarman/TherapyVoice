import { Routes, Route, Navigate } from 'react-router-dom'
import { isLoggedIn } from './auth'
import Home from './pages/Home'
import Login from './pages/Login'
import Record from './pages/Record'
import Note from './pages/Note'
import Settings from './pages/Settings'

function Protected({ children }) {
  return isLoggedIn() ? children : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Home /></Protected>} />
      <Route path="/record/:appointmentId" element={<Protected><Record /></Protected>} />
      <Route path="/note/:appointmentId" element={<Protected><Note /></Protected>} />
      <Route path="/settings" element={<Protected><Settings /></Protected>} />
    </Routes>
  )
}
