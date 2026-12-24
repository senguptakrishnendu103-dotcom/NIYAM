import { ThemeSwitch } from './ThemeSwitch'
import { useTheme } from '../hooks/useTheme'

export function ThemeControl({ compact = false, showLabel = false }: { compact?: boolean; showLabel?: boolean }) {
  const { theme, setTheme } = useTheme()
  return (
    <div className={`theme-control${compact ? ' theme-control--compact' : ''}`}>
      {showLabel && <span>Dark theme</span>}
      <ThemeSwitch
        checked={theme === 'dark'}
        onChange={checked => setTheme(checked ? 'dark' : 'light')}
      />
    </div>
  )
}
