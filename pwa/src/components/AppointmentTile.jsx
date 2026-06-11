export default function AppointmentTile({ appointment, onClick }) {
  const { client_name, start_time, end_time, has_note } = appointment

  return (
    <button className="tile" onClick={onClick}>
      <div className="tile-name">{client_name}</div>
      <div className="tile-time">{start_time} – {end_time}</div>
      {has_note && <div className="tile-badge">Note ready</div>}
    </button>
  )
}
