// Time/date display helpers. The backend sends 24-hour "HH:MM" strings;
// everything the user sees is 12-hour AM/PM.

export function to12Hour(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return hhmm || ''
  const [h, m] = hhmm.split(':').map(Number)
  const period = h >= 12 ? 'PM' : 'AM'
  const hour = h % 12 || 12
  return `${hour}:${String(m).padStart(2, '0')} ${period}`
}

export function timeRange(start, end) {
  return `${to12Hour(start)} – ${to12Hour(end)}`
}

export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate()
}

// "Today's schedule" / "Yesterday's schedule" / "Monday's schedule"
export function scheduleLabel(date) {
  const today = new Date()
  if (isSameDay(date, today)) return "Today's schedule"
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (isSameDay(date, yesterday)) return "Yesterday's schedule"
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  if (isSameDay(date, tomorrow)) return "Tomorrow's schedule"
  return `${date.toLocaleDateString('en-US', { weekday: 'long' })}'s schedule`
}

export function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}
