import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import AppointmentTile from '../components/AppointmentTile'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'

async function fetchAppointments() {
  const res = await authFetch(`${API_BASE_URL}/appointments`)
  if (res.status === 401) throw new Error('401')
  if (!res.ok) throw new Error('Failed to fetch appointments')
  return res.json()
}

export default function Home() {
  const navigate = useNavigate()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['appointments'],
    queryFn: fetchAppointments,
    refetchInterval: 60 * 60 * 1000,
  })

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  })

  return (
    <div className="page">
      <header className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1>TherapyVoice</h1>
            <p className="date">{today}</p>
          </div>
          <button onClick={() => navigate('/settings')} style={{ background: 'none', border: 'none', color: 'white', fontSize: '1.4rem', cursor: 'pointer', padding: 0 }}>⚙️</button>
        </div>
      </header>

      <main>
        {isLoading && <p className="status-text">Loading appointments...</p>}

        {isError && (
          <div className="error-box">
            <p>Could not reach the server.</p>
            <button className="btn-secondary" onClick={refetch}>Retry</button>
          </div>
        )}

        {data && data.appointments.length === 0 && (
          <p className="status-text">No appointments today.</p>
        )}

        {data && data.appointments.length > 0 && (
          <div className="tile-grid">
            {data.appointments.map(appt => (
              <AppointmentTile
                key={appt.id}
                appointment={appt}
                onClick={() => appt.has_note
                  ? navigate(`/note/${appt.id}`, { state: { appointment: appt } })
                  : navigate(`/record/${appt.id}`, { state: { appointment: appt } })
                }
              />
            ))}
          </div>
        )}
      </main>

      <button className="btn-refresh" onClick={refetch} aria-label="Refresh">↻</button>
    </div>
  )
}
