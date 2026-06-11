import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import AppointmentTile from '../components/AppointmentTile'
import { API_BASE_URL } from '../config'
import { authFetch } from '../auth'

async function fetchAppointments() {
  const res = await authFetch(`${API_BASE_URL}/appointments`)
  if (!res.ok) throw new Error('Failed to fetch appointments')
  return res.json()
}

// The Record tab in the bottom nav lands here: pick which session to record for.
export default function RecordPicker() {
  const navigate = useNavigate()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['appointments'],
    queryFn: fetchAppointments,
  })

  return (
    <div className="page">
      <header className="page-header">
        <h1>Record a session note</h1>
        <p className="subtitle">Choose the appointment you want to record for</p>
      </header>

      <main>
        {isLoading && (
          <div className="tile-grid">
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
          <p className="status-text">No appointments today to record for.</p>
        )}

        {data && data.appointments.length > 0 && (
          <div className="tile-grid">
            {data.appointments.map(appt => (
              <AppointmentTile
                key={appt.id}
                appointment={appt}
                onClick={() => navigate(`/record/${appt.id}`, { state: { appointment: appt } })}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
