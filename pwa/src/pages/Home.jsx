import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import AppointmentTile from '../components/AppointmentTile'
import { API_BASE_URL } from '../config'
import { authFetch, getStoredUser, fetchMe } from '../auth'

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

  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    initialData: getStoredUser,
    staleTime: 10 * 60 * 1000,
  })

  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  })

  return (
    <div className="page">
      <header className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h1>{user?.display_name ? `Hi, ${user.display_name}` : 'TherapyVoice'}</h1>
            <p className="date">{today}</p>
          </div>
          {user?.display_name && <span className="header-user">TherapyVoice</span>}
        </div>
      </header>

      <main>
        {isLoading && (
          <div className="tile-grid" aria-label="Loading appointments">
            <div className="skeleton-tile" />
            <div className="skeleton-tile" />
            <div className="skeleton-tile" />
          </div>
        )}

        {isError && (
          <div className="error-box">
            <p>Could not reach the server.</p>
            <button className="btn-secondary" onClick={refetch}>Retry</button>
          </div>
        )}

        {data && data.appointments.length === 0 && (
          <p className="status-text">No appointments today. Enjoy the quiet ✨</p>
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
