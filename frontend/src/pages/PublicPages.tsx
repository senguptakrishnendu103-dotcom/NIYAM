import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './landingPage.css'
import {
  ArrowRight, BadgeCheck, Building2, CheckCircle2, ClipboardCheck,
  Eye, EyeOff, FileSearch, Menu, ShieldCheck, X
} from 'lucide-react'
import { Brand } from '../components/Brand'
import { ThemeControl } from '../components/ThemeControl'
import { authService } from '../services/authService'
import { supabaseConfigured } from '../lib/supabase'

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="public-page">
      <header className="public-header">
        <Brand />
        <nav className={`public-nav${menuOpen ? ' public-nav--open' : ''}`} id="public-navigation" aria-label="Main navigation">
          <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a>
          <a href="#how" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#trust" onClick={() => setMenuOpen(false)}>Trust</a>
        </nav>
        <div className="header-actions">
          <ThemeControl compact />
          <Link className="text-link" to="/login">Sign in</Link>
          <button
            className="mobile-menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-controls="public-navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(open => !open)}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <Link className="button primary" to="/signup" aria-label="Get started">
            <span>Get started</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </header>
      <main>
        <section className="hero-section">
          <img
            className="hero-backdrop"
            src="/niyam-compliance-backdrop.svg"
            alt=""
            aria-hidden="true"
          />
          <div className="hero-copy">
            <div className="eyebrow"><Building2 size={14} /> Healthcare compliance workspace for India</div>
            <h1>Bring compliance evidence <span>into clear view.</span></h1>
            <p>NIYAM brings facility profiles, PDF evidence, and review progress into one workspace, with source-linked rule matches when reviewed catalog entries are available.</p>
            <div className="hero-actions">
              <Link className="button primary large" to="/signup">Create your workspace <ArrowRight size={17} /></Link>
              <a className="button secondary large" href="#how">See how it works</a>
            </div>
            <div className="hero-proof"><ShieldCheck size={18} /><span>Built to organise review, not replace qualified regulatory judgment.</span></div>
          </div>
          <div className="hero-visual">
            <div className="visual-grid" />
            <div className="assessment-card">
              <div className="card-head"><span>Workspace preview</span><span className="sample-badge">Sample data</span></div>
              <div className="facility-row"><div className="facility-icon"><Building2 size={20} /></div><div><strong>Example healthcare facility</strong><span>Illustrative workspace · India</span></div></div>
              <div className="progress-area"><div className="progress-label"><span>Recorded progress</span><strong>68%</strong></div><div className="progress-track"><span style={{ width: '68%' }} /></div></div>
              <div className="mini-stats">
                <div><strong>14</strong><span>Evidence added</span></div>
                <div><strong>6</strong><span>Needs review</span></div>
                <div><strong>4</strong><span>Still to add</span></div>
              </div>
            </div>
          </div>
        </section>
        <section className="feature-section" id="platform">
          <div className="section-heading"><div><span className="eyebrow">A practical workspace</span><h2>Keep facility details, evidence, and review in view.</h2></div><p>Structured facility profiles and documents support preliminary rule matches when reviewed catalog entries are available.</p></div>
          <div className="feature-grid">
            <Feature icon={<FileSearch />} title="Find facility documents" text="Upload, categorise, preview, and manage PDF evidence in one place." />
            <Feature icon={<ClipboardCheck />} title="Track assessment records" text="Create facility-specific records and keep their saved status and progress visible." />
            <Feature icon={<CheckCircle2 />} title="Review potential requirements" text="See source-linked rule matches and missing facility details without treating them as legal conclusions." />
            <Feature icon={<ShieldCheck />} title="Keep access controlled" text="When connected to Supabase, facility-scoped policies protect records and PDF storage." />
          </div>
        </section>
        <section className="how-section" id="how">
          <div className="section-heading"><div><span className="eyebrow">How it works</span><h2>A straightforward path from setup to review.</h2></div></div>
          <div className="steps">
            <Step number="01" title="Set up your facility" text="Add organisation and facility details to establish a workspace for your records." />
            <Step number="02" title="Add source documents" text="Upload and categorise PDFs so evidence stays easy to locate." />
            <Step number="03" title="Review potential matches" text="Inspect source-linked rule results, fill in missing facility details, and keep qualified human review in control." />
          </div>
        </section>
        <section className="trust-section" id="trust">
          <div><BadgeCheck size={30} /><h2>A workspace for organisation—not legal conclusions.</h2><p>NIYAM can show preliminary matches from approved, source-linked rule data when available. It does not determine legal compliance; qualified professionals remain responsible for reviewing every result.</p></div>
          <div className="trust-points"><span><CheckCircle2 /> Human review stays in control</span><span><CheckCircle2 /> Source documents stay central</span><span><CheckCircle2 /> Facility-scoped access policies</span></div>
        </section>
        <section className="final-cta">
          <div><span className="eyebrow">Start with a clear workspace</span><h2>Make your next review easier to organise.</h2><p>Bring facility PDFs and assessment records together in NIYAM.</p></div>
          <Link className="button primary large" to="/signup">Create your workspace <ArrowRight size={17} /></Link>
        </section>
      </main>
      <footer><Brand /><p>Compliance. With clarity.</p><span>© 2026 NIYAM. MVP foundation.</span></footer>
    </div>
  )
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <article className="feature-card"><div className="feature-icon">{icon}</div><h3>{title}</h3><p>{text}</p></article>
}
function Step({ number, title, text }: { number: string; title: string; text: string }) {
  return <article className="step-card"><span>{number}</span><h3>{title}</h3><p>{text}</p></article>
}

export function AuthPage({ mode }: { mode: 'login' | 'signup' | 'forgot' | 'reset' }) {
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const emailInput = useRef<HTMLInputElement>(null)
  const titles = {
    login: ['Welcome back', 'Sign in to your NIYAM workspace'],
    signup: ['Create your workspace', 'Start organising healthcare compliance'],
    forgot: ['Reset your password', 'We will send instructions to your email'],
    reset: ['Choose a new password', 'Use at least 8 characters for your new password'],
  }
  const strength = password.length >= 12 ? 'Strong' : password.length >= 8 ? 'Good' : password.length ? 'Add more characters' : ''
  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!supabaseConfigured) {
      setError('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env and restart the frontend.')
      return
    }
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Enter your full name to create an account.')
      return
    }
    if ((mode === 'signup' || mode === 'reset') && password !== confirmation) {
      setError('Passwords do not match.')
      return
    }
    if ((mode === 'signup' || mode === 'reset') && password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signup') {
        const result = await authService.signUp(fullName.trim(), email.trim(), password)
        if (result.session) navigate('/onboarding')
        else setMessage('Account created. Check your inbox to verify your email, then sign in.')
      } else if (mode === 'login') {
        await authService.signIn(email.trim(), password)
        navigate('/app')
      } else if (mode === 'forgot') {
        await authService.requestPasswordReset(email.trim())
        setMessage('If an account exists for this email, password reset instructions have been sent.')
      } else {
        await authService.updatePassword(password)
        setMessage('Password updated. Your secure session is active.')
        navigate('/onboarding')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The request could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const onGoogleSignIn = async () => {
    setError('')
    setMessage('')
    if (!supabaseConfigured) {
      setError('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env and restart the frontend.')
      return
    }
    setBusy(true)
    try {
      await authService.signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Google sign-in could not be started. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  const onMagicLink = async () => {
    setError('')
    setMessage('')
    if (!supabaseConfigured) {
      setError('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env and restart the frontend.')
      return
    }
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Enter your full name to create an account.')
      return
    }
    if (!emailInput.current?.reportValidity()) return
    setBusy(true)
    try {
      await authService.sendMagicLink(email.trim(), {
        shouldCreateUser: mode === 'signup',
        ...(mode === 'signup' ? { fullName: fullName.trim() } : {}),
      })
      setMessage(mode === 'signup'
        ? 'Check your inbox for a secure sign-in link to finish creating your account.'
        : 'If an account exists for this email, a secure sign-in link has been sent.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The sign-in link could not be sent. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="auth-page">
      <div className="auth-visual"><Brand /><div><span className="eyebrow light">NIYAM workspace</span><h2>Compliance.<br />With clarity.</h2><p>A structured environment for healthcare compliance evidence and review.</p></div></div>
      <div className="auth-form-wrap">
        <Link className="mobile-brand" to="/">← NIYAM</Link>
        <form className="auth-form" onSubmit={onSubmit}>
            <ThemeControl compact showLabel />
            <h1>{titles[mode][0]}</h1><p className="form-subtitle">{titles[mode][1]}</p>
            {(mode === 'login' || mode === 'signup') && <>
              <button className="button secondary auth-oauth-button" type="button" onClick={onGoogleSignIn} disabled={busy || !supabaseConfigured}>
                <span className="google-mark" aria-hidden="true">G</span>
                {busy ? 'Please wait…' : 'Continue with Google'}
              </button>
              <div className="auth-divider"><span>or continue with email</span></div>
            </>}
            {mode === 'signup' && <label>Full name<input required value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" placeholder="Enter your full name" /></label>}
            {mode !== 'reset' && <label>Email address<input ref={emailInput} required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="name@organisation.com" /></label>}
            {(mode === 'login' || mode === 'signup') && <>
              <button className="button secondary auth-magic-link-button" type="button" onClick={onMagicLink} disabled={busy || !supabaseConfigured}>
                {busy ? 'Sending link…' : 'Email me a sign-in link'}
              </button>
              <div className="auth-divider"><span>or use a password</span></div>
            </>}
            {mode !== 'forgot' && <label><span className="password-label"><span>Password</span>{mode === 'login' && <Link to="/forgot-password">Forgot password?</Link>}</span><span className="password-input"><input required minLength={mode === 'signup' || mode === 'reset' ? 8 : undefined} type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? 'Enter password' : 'At least 8 characters'} /><button type="button" className="icon-button password-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span>{mode === 'signup' && strength && <small className="password-strength">Password length: {strength}</small>}</label>}
            {(mode === 'signup' || mode === 'reset') && <label>Confirm password<input required minLength={8} type="password" value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="new-password" placeholder="Re-enter password" /></label>}
            {error && <p className="auth-feedback error" role="alert">{error}</p>}
            {message && <p className="auth-feedback success" role="status">{message}</p>}
            {!supabaseConfigured && <div className="demo-note">Supabase setup required: add the project URL and anon/publishable key to frontend/.env. No demo authentication is enabled.</div>}
            <button className="button primary auth-button" type="submit" disabled={busy || !supabaseConfigured}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset instructions' : 'Update password'} <ArrowRight size={16} /></button>
            {mode === 'login' ? <p className="switch-auth">New to NIYAM? <Link to="/signup">Create an account</Link></p> : mode === 'signup' || mode === 'forgot' ? <p className="switch-auth"><Link to="/login">Back to sign in</Link></p> : null}
        </form>
      </div>
    </div>
  )
}
