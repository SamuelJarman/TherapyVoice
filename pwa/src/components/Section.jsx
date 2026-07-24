// Collapsible card section used on the AI Profile and Settings pages.
const Chevron = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9l6 6 6-6" />
  </svg>
)

export default function Section({ id, icon, title, meta, open, onToggle, children }) {
  return (
    <div className={`acc ${open ? 'open' : ''}`}>
      <button className="acc-head" onClick={() => onToggle(id)} aria-expanded={open}>
        <span className="acc-icon">{icon}</span>
        <span className="acc-titles">
          <span className="acc-title">{title}</span>
          {meta && <span className="acc-meta">{meta}</span>}
        </span>
        <span className="acc-chev">{Chevron}</span>
      </button>
      {open && <div className="acc-body">{children}</div>}
    </div>
  )
}
