import { useState, useRef, useEffect } from 'react'

function fmt(seconds) {
  if (!isFinite(seconds) || seconds < 0) seconds = 0
  const m = Math.floor(seconds / 60)
  const s = String(Math.floor(seconds % 60)).padStart(2, '0')
  return `${m}:${s}`
}

// Custom playback UI for the recording preview. fallbackDuration covers the
// Chromium quirk where MediaRecorder blobs report duration=Infinity.
export default function AudioPlayer({ src, fallbackDuration = 0 }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(fallbackDuration)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    function onLoaded() {
      if (isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration)
    }
    function onTime() {
      setCurrentTime(audio.currentTime)
      if (isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration)
    }
    function onEnded() {
      setPlaying(false)
      setCurrentTime(0)
      audio.currentTime = 0
    }

    audio.addEventListener('loadedmetadata', onLoaded)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('ended', onEnded)
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('ended', onEnded)
    }
  }, [src])

  function togglePlay() {
    const audio = audioRef.current
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      audio.play()
      setPlaying(true)
    }
  }

  function seek(value) {
    const audio = audioRef.current
    audio.currentTime = value
    setCurrentTime(value)
  }

  function skip(delta) {
    const audio = audioRef.current
    seek(Math.min(Math.max(0, audio.currentTime + delta), duration || Infinity))
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="audio-player">
      <audio ref={audioRef} src={src} preload="metadata" />

      <div className="player-controls">
        <button className="player-skip" onClick={() => skip(-10)} aria-label="Back 10 seconds">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" />
          </svg>
          <span>10</span>
        </button>

        <button className="player-play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.5"/><rect x="14" y="4" width="4" height="16" rx="1.5"/></svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5a1 1 0 0 1 1.54-.84l10 6.5a1 1 0 0 1 0 1.68l-10 6.5A1 1 0 0 1 8 18.5z"/></svg>
          )}
        </button>

        <button className="player-skip" onClick={() => skip(10)} aria-label="Forward 10 seconds">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" />
          </svg>
          <span>10</span>
        </button>
      </div>

      <div className="player-track">
        <input
          type="range"
          min="0"
          max={duration || 1}
          step="0.1"
          value={Math.min(currentTime, duration || 1)}
          onChange={e => seek(Number(e.target.value))}
          style={{ '--progress': `${progress}%` }}
          aria-label="Seek"
        />
        <div className="player-times">
          <span>{fmt(currentTime)}</span>
          <span>{fmt(duration)}</span>
        </div>
      </div>
    </div>
  )
}
