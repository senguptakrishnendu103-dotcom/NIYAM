import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Download, FileText, Send } from 'lucide-react'
import { DemoBadge } from '../components/DemoBadge'
import { LoadingIndicator } from '../components/LoadingIndicator'
import { ThemeControl } from '../components/ThemeControl'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { Button } from '../components/ui/button'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { assessmentService } from '../services/assessmentService'
import { profileService } from '../services/profileService'
import { supabaseConfigured } from '../lib/supabase'
import type { FacilityAssessment } from '../services/assessmentService'

function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="page-actions"><ThemeControl compact />{action}</div></div>
}

export function AssessmentsPage() {
  const { facility, session } = useAuth()
  const [rows,setRows]=useState<FacilityAssessment[]>([])
  const [name,setName]=useState('')
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const fetchRows=useCallback(()=>facility?assessmentService.list(facility.id):Promise.resolve([]),[facility])
  useEffect(()=>{
    let active=true
    void fetchRows().then(data=>{if(active)setRows(data)}).catch(caught=>{if(active)setError(caught instanceof Error?caught.message:'Unable to load assessments.')}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[fetchRows])
  const load=async()=>setRows(await fetchRows())
  const create=async()=>{
    if(!facility||!session?.user.id||!name.trim())return
    setBusy(true);setError('')
    try{await assessmentService.create(facility.id,session.user.id,name.trim());setName('');await load()}
    catch(caught){setError(caught instanceof Error?caught.message:'Unable to create assessment.')}
    finally{setBusy(false)}
  }
  return <div className="page">
    <PageHeader title="Compliance Assessments" subtitle="Structured review workspaces for your organisation." />
    <div className="demo-banner"><span className="status-pill neutral">{supabaseConfigured?'SUPABASE DATA':'SETUP REQUIRED'}</span><p>Assessment records are stored in your facility. Automated legal assessments and findings are not enabled.</p></div>
    {error&&<p className="auth-feedback error" role="alert">{error}</p>}
    <section className="panel findings-panel">
      <div className="panel-head"><div><h2>Your assessments</h2><p>Progress is updated only from saved assessment records.</p></div></div>
      <div className="new-assessment-row"><input aria-label="Assessment name" value={name} onChange={e=>setName(e.target.value)} placeholder="Name a new assessment"/><Button onClick={()=>void create()} disabled={busy||!name.trim()}>{busy?'Creating…':'Create assessment'}</Button></div>
      {loading?<LoadingIndicator label="Loading assessments…" inline/>:rows.length?rows.map(row=><article className="finding" key={row.id}>
        <div className="finding-main"><span className="finding-index"><FileText size={15}/></span><div><h3>{row.assessment_name}</h3><p>Created {new Date(row.created_at).toLocaleDateString()}</p><small>{row.overall_progress}% recorded progress</small></div></div>
        <span className="status-pill neutral">{row.assessment_status}</span>
      </article>):<p className="empty-state">No assessment records yet. Create one to start organising a human-led review.</p>}
    </section>
  </div>
}

export function AssistantPage() {
  const [messages, setMessages] = useState([
    { role:'assistant', text:'Hello. I am the NIYAM workspace assistant. Ask a question about your uploaded compliance documents or prepare a structured review topic. Demo responses are clearly illustrative.' }
  ])
  const [input,setInput]=useState('')
  const send = (text = input) => {
    if (!text.trim()) return
    setMessages(m=>[...m,{role:'user',text},{role:'assistant',text:'This is a demo response. In a configured workspace, I would identify relevant verified regulatory documents, generate an answer and show source citations. No regulatory citation has been fabricated for this response.'}])
    setInput('')
  }
  return <div className="page assistant-page"><PageHeader title="AI Assistant" subtitle="Explore compliance documents through a source-aware assistant interface." />
    <div className="assistant-layout"><aside className="panel conversations"><div className="panel-head"><h2>Conversations</h2><button className="icon-button" onClick={()=>setMessages([{ role:'assistant', text:'New conversation started. Demo assistant is ready.' }])}>+</button></div><button className="conversation active"><span>Facility documentation review</span><small>Today</small></button><button className="conversation"><span>Evidence gap discussion</span><small>Yesterday</small></button></aside>
      <section className="chat-panel"><div className="chat-head"><div><strong>NIYAM workspace assistant</strong><span><i /> Demo mode</span></div><button className="button secondary small" onClick={()=>setMessages([{ role:'assistant', text:'Conversation cleared. How can I help with your demo workspace?' }])}>Clear chat</button></div>
        <div className="chat-messages">{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><div className="message-avatar">{m.role==='assistant'?'N':'AS'}</div><div><p>{m.text}</p>{m.role==='assistant'&&i>0&&<div className="source-note"><FileText size={14}/><span>Sources will appear here in future Gemini/RAG integration</span></div>}</div></div>)}</div>
        {messages.length===1&&<div className="suggestions">{['What evidence is missing?','How should I prepare for review?','Summarise this assessment'].map(q=><button key={q} onClick={()=>send(q)}>{q}<ArrowRight size={14}/></button>)}</div>}
        <form className="chat-input" onSubmit={e=>{e.preventDefault();send()}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask about your compliance workspace..." /><button type="submit" aria-label="Send message"><Send size={18}/></button></form>
      </section>
    </div>
  </div>
}

export function ReportsPage() {
  const reports=[
    ['Hospital readiness review','Akshaya Multispeciality Centre','18 Dec 2026','Ready','PDF'],
    ['Facility safety evidence','Akshaya Multispeciality Centre','12 Dec 2026','Draft','PDF'],
    ['Clinical governance review','Akshaya Multispeciality Centre','28 Nov 2026','Ready','PDF'],
  ]
  return <div className="page"><PageHeader title="Reports" subtitle="Prepare and download structured assessment reports." action={<button className="button primary">Generate report</button>} />
    <div className="demo-banner"><span><DemoBadge /></span><p>Report previews use demonstration records. PDF export integration is under development.</p></div>
    <section className="panel report-panel"><div className="report-grid report-head"><span>Report</span><span>Organisation</span><span>Assessment date</span><span>Status</span><span /></div>{reports.map(r=><div className="report-grid" key={r[0]}><span className="report-name"><div><FileText/></div><strong>{r[0]}</strong></span><span>{r[1]}</span><span>{r[2]}</span><span><b className={`status-pill ${r[3]==='Ready'?'success':'neutral'}`}>{r[3]}</b></span><button className="icon-button" aria-label="Download report" onClick={()=>alert('Demo export: ReportLab integration is under development.')}><Download/></button></div>)}</section>
  </div>
}

export function SettingsPage() {
  const [tab,setTab]=useState('Organisation')
  const { facility, session } = useAuth()
  const { theme, setTheme } = useTheme()
  const [fullName,setFullName]=useState('')
  const [email,setEmail]=useState('')
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState('')
  useEffect(()=>{
    if(!session?.user.id)return
    void profileService.get(session.user.id).then(profile=>{
      setFullName(profile.full_name??'')
      setEmail(profile.email)
    }).catch(caught=>setFeedback(caught instanceof Error?caught.message:'Unable to load profile.'))
  },[session?.user.id])
  const saveProfile=async()=>{
    if(!session?.user.id||!fullName.trim())return
    setBusy(true);setFeedback('')
    try{const profile=await profileService.updateName(session.user.id,fullName.trim());setFullName(profile.full_name??'');setFeedback('Profile saved.')}
    catch(caught){setFeedback(caught instanceof Error?caught.message:'Unable to save profile.')}
    finally{setBusy(false)}
  }
  return (
    <div className="page">
      <PageHeader title="Settings" subtitle="Manage profile, preferences and account security." />
      <div className="settings-layout">
        <aside className="panel settings-tabs">
          {['Organisation','User profile','Appearance','Notifications','Security & privacy'].map(t =>
            <button className={tab===t?'active':''} key={t} onClick={()=>setTab(t)}>{t}</button>
          )}
        </aside>
        <section className="panel settings-panel">
          <div className="panel-head"><h2>{tab}</h2>{tab==='User profile'&&<button className="button primary" onClick={()=>void saveProfile()} disabled={busy}>{busy?'Saving…':'Save profile'}</button>}</div>
          {feedback&&<p className={feedback.includes('saved')?'auth-feedback success':'auth-feedback error'} role="status">{feedback}</p>}
          {tab==='Notifications' ? (
            <div className="privacy-content"><h3>Notification preferences</h3><p>Notification delivery and preference persistence are not connected yet.</p></div>
          ) : tab==='Appearance' ? (
            <div className="privacy-content">
              <div className="appearance-setting">
                <div>
                  <h3>Dark theme</h3>
                  <p>Use a darker colour palette across NIYAM. Your choice is saved on this device.</p>
                </div>
                <ThemeSwitch checked={theme === 'dark'} onChange={checked => setTheme(checked ? 'dark' : 'light')} />
              </div>
            </div>
          ) : tab==='Security & privacy' ? (
            <div className="privacy-content">
              <h3>{supabaseConfigured?'Supabase security enabled':'Supabase setup required'}</h3>
              <p>{supabaseConfigured?'Authentication sessions are managed by Supabase and facility data is protected by row-level security.':'Add the project URL and anon key to enable Supabase authentication and database access.'} Do not upload patient-identifiable information to this MVP.</p>
            </div>
          ) : (
            <div className="form-grid settings-form">
              {tab==='Organisation' ? (
                <>
                  <label>Organisation name<input readOnly value={facility?.name??''}/></label>
                  <label>Organisation type<input readOnly value={facility?.facility_type??''}/></label>
                  <label>State<input readOnly value={facility?.state??''}/></label>
                  <label>City<input readOnly value={facility?.city??''}/></label>
                  <p className="empty-state">Edit organisation details from the Organisation page.</p>
                </>
              ) : (
                <>
                  <label>Full name<input value={fullName} onChange={e=>setFullName(e.target.value)} required/></label>
                  <label>Email address<input type="email" value={email} readOnly/></label>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
