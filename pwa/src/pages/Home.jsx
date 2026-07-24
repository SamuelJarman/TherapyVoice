import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import AppointmentTile from '../components/AppointmentTile'
import DayStrip from '../components/DayStrip'
import { API_BASE_URL } from '../config'
import { authFetch, getStoredUser, fetchMe } from '../auth'
import { toISODate, scheduleLabel, greeting } from '../time'

async function fetchAppointments(dateISO) {
  const res = await authFetch(`${API_BASE_URL}/appointments?date_str=${dateISO}`)
  if (res.status === 401) throw new Error('401')
  if (!res.ok) throw new Error('Failed to fetch appointments')
  return res.json()
}

function ProgressRing({ done, total }) {
  const r = 22
  const c = 2 * Math.PI * r
  const frac = total > 0 ? done / total : 0
  return (
    <div className="ring-wrap" title={`${done} of ${total} notes written`}>
      <svg width="52" height="52" viewBox="0 0 52 52">
        <circle className="ring-track" cx="26" cy="26" r={r} fill="none" strokeWidth="5" />
        <circle
          className="ring-fill"
          cx="26" cy="26" r={r} fill="none" strokeWidth="5" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
        />
      </svg>
      <span className="ring-label">{done}/{total}</span>
    </div>
  )
}

export default function Home() {
  const navigate = useNavigate()
  const [selectedISO, setSelectedISO] = useState(() => toISODate(new Date()))
  const selectedDate = new Date(`${selectedISO}T12:00:00`)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['appointments', selectedISO],
    queryFn: () => fetchAppointments(selectedISO),
    refetchInterval: 60 * 60 * 1000,
  })

  const { data: user } = useQuery({
    queryKey: ['me'],
    queryFn: fetchMe,
    initialData: getStoredUser,
    staleTime: 10 * 60 * 1000,
  })

  const appointments = data?.appointments ?? []
  const notesDone = appointments.filter(a => a.has_note).length
  const longDate = selectedDate.toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  })

  return (
    <div className="page">
      <header className="page-header">
        <p className="eyebrow">{greeting()}</p>
        <h1>{user?.display_name || 'GottNotes'}</h1>
        <DayStrip selected={selectedISO} onSelect={iso => setSelectedISO(iso)} />
      </header>

      <main>
        <div className="schedule-head">
          <div>
            <h2>{scheduleLabel(selectedDate)}</h2>
            <p className="sub">{longDate}</p>
          </div>
          {appointments.length > 0 && (
            <ProgressRing done={notesDone} total={appointments.length} />
          )}
        </div>

        {isLoading && (
          <div className="appt-list" aria-label="Loading appointments">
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

        {data && appointments.length === 0 && (
          <div className="empty-day">
            <div className="glyph">~</div>
            <p>No sessions this day. Enjoy the quiet.</p>
          </div>
        )}

        {appointments.length > 0 && (
          <div className="appt-list stagger">
            {appointments.map(appt => (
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
