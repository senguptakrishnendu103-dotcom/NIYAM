import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Building2, ChevronLeft, ChevronRight, FileCheck2, FileText,
  LayoutDashboard, LogOut, MessageSquareText, Settings, ShieldCheck, UploadCloud
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { useAuth } from '../hooks/useAuth'
import { authService } from '../services/authService'

const navItems = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/organisation', label: 'Organisation', icon: Building2 },
  { to: '/app/documents', label: 'Documents', icon: UploadCloud },
  { to: '/app/assessments', label: 'Compliance Assessments', icon: FileCheck2 },
  { to: '/app/assistant', label: 'AI Assistant', icon: MessageSquareText },
  { to: '/app/reports', label: 'Reports', icon: FileText },
  { to: '/app/reviewer', label: 'Reviewer Console', icon: ShieldCheck },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const navigate = useNavigate()
  const { session } = useAuth()
  const fullName = session?.user.user_metadata.full_name || session?.user.email || 'NIYAM user'
  const initials = fullName.split(/\s+/).slice(0,2).map((part: string) => part[0]?.toUpperCase()).join('')
  const logout = async () => {
    setLogoutError('')
    try {
      await authService.signOut()
      navigate('/login')
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : 'Unable to sign out. Please retry.')
    }
  }

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Brand compact={collapsed} />
          <button className="icon-button collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar">
            {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon size={19} strokeWidth={1.8} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        {logoutError && <div className="sidebar-error" role="alert">{logoutError}</div>}
        <div className="sidebar-user">
          <div className="avatar">{initials}</div>
          <div className="user-copy">
            <strong>{fullName}</strong>
            <span>{session?.user.email}</span>
          </div>
          <button className="icon-button" onClick={() => void logout()} aria-label="Log out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}
