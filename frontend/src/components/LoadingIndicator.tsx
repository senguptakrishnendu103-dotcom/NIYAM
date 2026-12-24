/* From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/new-kangaroo-60
MIT License, Copyright (c) andrew-demchenk0 (A) */
import './cubeLoader.css'

export function LoadingIndicator({ label, inline = false }: { label: string; inline?: boolean }) {
  return (
    <div
      className={`niyam-loading-indicator${inline ? ' niyam-loading-indicator--inline' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="niyam-cube-loader" aria-hidden="true">
        <div className="niyam-cube-top" />
        <div className="niyam-cube-wrapper">
          {[0, 1, 2, 3].map(index => <span className="niyam-cube-span" key={index} />)}
        </div>
      </div>
      <span className="niyam-loading-label">{label}</span>
    </div>
  )
}
