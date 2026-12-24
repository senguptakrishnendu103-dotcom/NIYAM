import { Link } from 'react-router-dom'

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" to="/" aria-label="NIYAM home">
      <img className="brand-mark" src="/niyam-logo.png" alt="" />
      {!compact && <span className="brand-name">NIYAM</span>}
    </Link>
  )
}
