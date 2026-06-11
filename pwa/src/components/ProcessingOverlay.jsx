import { useState, useEffect } from 'react'

const CYCLE_MESSAGES = [
  'Transcribing your session…',
  'Analysing content…',
  'Generating DAP note…',
]

// Soft pulsing iris waveform — pure CSS keyframes, bars staggered in index.css
function Waveform() {
  const bars = [18, 34, 52, 70, 80, 70, 52, 34, 18]
  return (
    <svg className="waveform" viewBox="0 0 220 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      {bars.map((h, i) => (
        <rect
          key={i}
          className="bar"
          x={14 + i * 22}
          y={(96 - h) / 2}
          width="10"
          height={h}
          rx="5"
        />
      ))}
    </svg>
  )
}

export default function ProcessingOverlay({ queued = false }) {
  const [msgIndex, setMsgIndex] = useState(0)

  useEffect(() => {
    if (queued) return
    const interval = setInterval(() => {
      setMsgIndex(i => (i + 1) % CYCLE_MESSAGES.length)
    }, 4000)
    return () => clearInterval(interval)
  }, [queued])

  const message = queued ? 'Waiting in queue…' : CYCLE_MESSAGES[msgIndex]

  return (
    <div className="processing-overlay" role="status">
      <Waveform />
      <p className="processing-status" key={message}>{message}</p>
      <p className="processing-subtext">
        Your note is being prepared. This usually takes about a minute —<br />
        it's safe to keep this screen open.
      </p>
    </div>
  )
}
