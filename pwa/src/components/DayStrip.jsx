import { useEffect, useRef } from 'react'
import { toISODate, isSameDay } from '../time'

// Horizontal date selector: a week back and a week ahead, centred on today.
const DAYS_BACK = 7
const DAYS_AHEAD = 7

function buildDays() {
  const days = []
  const today = new Date()
  for (let offset = -DAYS_BACK; offset <= DAYS_AHEAD; offset++) {
    const d = new Date(today)
    d.setDate(today.getDate() + offset)
    days.push(d)
  }
  return days
}

export default function DayStrip({ selected, onSelect }) {
  const stripRef = useRef(null)
  const selectedRef = useRef(null)
  const days = buildDays()
  const today = new Date()

  // Keep the selected chip in view (centres today on first render)
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [selected])

  return (
    <div className="day-strip" ref={stripRef} role="tablist" aria-label="Pick a day">
      {days.map(d => {
        const iso = toISODate(d)
        const isSelected = iso === selected
        const isToday = isSameDay(d, today)
        return (
          <button
            key={iso}
            ref={isSelected ? selectedRef : null}
            role="tab"
            aria-selected={isSelected}
            className={`day-chip ${isSelected ? 'selected' : ''}`}
            onClick={() => onSelect(iso, d)}
          >
            <span className="dow">{d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 3)}</span>
            <span className="num">{d.getDate()}</span>
            {isToday && <span className="today-dot" aria-label="Today" />}
          </button>
        )
      })}
    </div>
  )
}
