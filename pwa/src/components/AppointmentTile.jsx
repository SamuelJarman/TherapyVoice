import { to12Hour } from '../time'

const Arrow = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

export default function AppointmentTile({ appointment, onClick }) {
  const { client_name, start_time, end_time, has_note } = appointment
  const status = has_note ? 'done' : 'todo'

  return (
    <button className={`appt-card ${status}`} onClick={onClick}>
      <div className="appt-time">
        <span className="start">{to12Hour(start_time)}</span>
        <span className="end">to {to12Hour(end_time)}</span>
      </div>
      <div className="appt-rail" />
      <div className="appt-body">
        <div className="appt-name">{client_name}</div>
        <span className={`appt-status ${status}`}>
          {has_note ? 'Note ready' : 'Tap to record'}
        </span>
      </div>
      <span className="appt-arrow">{Arrow}</span>
    </button>
  )
}
