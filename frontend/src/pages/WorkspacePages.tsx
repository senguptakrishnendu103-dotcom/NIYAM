import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Download, FileText, Send } from 'lucide-react'
import { Brand } from '../components/Brand'
import { LoadingIndicator } from '../components/LoadingIndicator'
import { ThemeControl } from '../components/ThemeControl'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { Button } from '../components/ui/button'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { assessmentService } from '../services/assessmentService'
import { complianceService } from '../services/complianceService'
import { documentService } from '../services/documentService'
import { profileService } from '../services/profileService'
import { supabaseConfigured } from '../lib/supabase'
import type { FacilityAssessment } from '../services/assessmentService'
import type { UploadedDocument } from '../types/database.types'

function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="page-actions"><ThemeControl compact />{action}</div></div>
}

export function AssessmentsPage() {
  const { facility, session } = useAuth()
  const [rows,setRows]=useState<FacilityAssessment[]>([])
  const [requirements,setRequirements]=useState<Awaited<ReturnType<typeof complianceService.listFacilityRequirements>>>([])
  const [name,setName]=useState('')
  const [loading,setLoading]=useState(true)
  const [requirementsLoading,setRequirementsLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [requirementsError,setRequirementsError]=useState('')
  const fetchRows=useCallback(()=>facility?assessmentService.list(facility.id):Promise.resolve([]),[facility])
  const fetchRequirements=useCallback(()=>facility?complianceService.listFacilityRequirements(facility.id):Promise.resolve([]),[facility])
  useEffect(()=>{
    let active=true
    void fetchRows().then(data=>{if(active)setRows(data)}).catch(caught=>{if(active)setError(caught instanceof Error?caught.message:'Unable to load assessments.')}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[fetchRows])
  useEffect(()=>{
    let active=true
    void fetchRequirements().then(data=>{if(active)setRequirements(data)}).catch(caught=>{if(active)setRequirementsError(caught instanceof Error?caught.message:'Unable to evaluate facility requirements.')}).finally(()=>{if(active)setRequirementsLoading(false)})
    return()=>{active=false}
  },[fetchRequirements])
  const load=async()=>setRows(await fetchRows())
  const create=async()=>{
    if(!facility||!session?.user.id||!name.trim())return
    setBusy(true);setError('')
    try{await assessmentService.create(facility.id,name.trim());setName('');await load()}
    catch(caught){setError(caught instanceof Error?caught.message:'Unable to create assessment.')}
    finally{setBusy(false)}
  }
  return <div className="page">
    <PageHeader title="Compliance Assessments" subtitle="Structured review workspaces for your organisation." />
    <div className="demo-banner"><span className="status-pill neutral">{supabaseConfigured?'SUPABASE DATA':'SETUP REQUIRED'}</span><p>Rule matches are preliminary, source-linked recommendations. A qualified human must review every result; NIYAM does not make legal compliance decisions.</p></div>
    {error&&<p className="auth-feedback error" role="alert">{error}</p>}
    {requirementsError&&<p className="auth-feedback error" role="alert">Unable to load the applicability checklist: {requirementsError}</p>}
    <section className="panel findings-panel">
      <div className="panel-head"><div><h2>Rule applicability checklist</h2><p>Only reviewed, current requirements and rule versions can produce a potential match.</p></div></div>
      {requirementsLoading?<LoadingIndicator label="Evaluating reviewed rules…" inline/>:requirements.length?requirements.map(item=>{
        const statusLabel={
          APPLICABLE:'Potential match',
          NOT_APPLICABLE:'No match in this rule',
          NEEDS_INFORMATION:'Needs facility details',
          NEEDS_RESEARCH:'Needs source review',
        }[item.status]
        const statusClass=item.status==='APPLICABLE'?'success':item.status==='NEEDS_INFORMATION'?'warning':'neutral'
        return <article className="finding" key={item.requirement_id??item.title}>
          <div className="finding-main"><span className="finding-index"><FileText size={15}/></span><div><h3>{item.title??'Unnamed requirement'}</h3>
            <p>{item.reason}</p>
            <small>{[item.jurisdiction,item.issuing_authority,item.provision_reference].filter(Boolean).join(' · ')}</small>
            {item.source.url&&<p><a href={item.source.url} target="_blank" rel="noreferrer">Official source: {item.source.title??item.source.url}</a>{item.source.last_verified_at&&` · Verified ${new Date(item.source.last_verified_at).toLocaleDateString()}`}</p>}
            <div className="page-actions">
              {item.official_application_url&&<a className="text-link" href={item.official_application_url} target="_blank" rel="noreferrer">Official application</a>}
              {item.official_proforma_url&&<a className="text-link" href={item.official_proforma_url} target="_blank" rel="noreferrer">Official form</a>}
              {item.verification_url&&<a className="text-link" href={item.verification_url} target="_blank" rel="noreferrer">Verify</a>}
            </div>
          </div></div>
          <span className={`status-pill ${statusClass}`}>{statusLabel}{item.human_review_required?' · Human review':''}</span>
        </article>
      }):<p className="empty-state">No reviewed requirements are available for this facility yet. This is not evidence that the facility has no regulatory obligations.</p>}
    </section>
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
  const { facility } = useAuth()
  const [assessments,setAssessments]=useState<FacilityAssessment[]>([])
  const [documents,setDocuments]=useState<UploadedDocument[]>([])
  const [requirements,setRequirements]=useState<Awaited<ReturnType<typeof complianceService.listFacilityRequirements>>>([])
  const [generatedAt,setGeneratedAt]=useState('')
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const load=useCallback(async()=>{
    if(!facility)return null
    const [assessmentRows,documentRows,requirementRows]=await Promise.all([
      assessmentService.list(facility.id),
      documentService.list(facility.id),
      complianceService.listFacilityRequirements(facility.id),
    ])
    return {assessmentRows,documentRows,requirementRows,generatedAt:new Date().toLocaleString()}
  },[facility])
  useEffect(()=>{
    let active=true
    void load().then(data=>{
      if(active&&data){
        setAssessments(data.assessmentRows)
        setDocuments(data.documentRows)
        setRequirements(data.requirementRows)
        setGeneratedAt(data.generatedAt)
      }
    }).catch(caught=>{if(active)setError(caught instanceof Error?caught.message:'Unable to load report data.')}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[load])
  const documentCategories=[...new Set(documents.map(document=>document.document_category))]
  return <div className="page">
    <PageHeader title="Reports" subtitle="Prepare a source-linked facility snapshot for human review." action={<button className="button primary no-print" onClick={()=>window.print()} disabled={loading||Boolean(error)}><Download size={16}/> Print / Save as PDF</button>} />
    <div className="demo-banner no-print"><span className="status-pill neutral">HUMAN REVIEW</span><p>This report summarises saved workspace data and rule matches; it is not a compliance certificate or a complete list of legal obligations.</p></div>
    {error&&<p className="auth-feedback error no-print" role="alert">Unable to prepare report: {error}</p>}
    {loading?<LoadingIndicator label="Preparing report data…" inline/>:facility&&!error&&<article className="print-report">
      <header className="report-title"><Brand/><div><h1>Facility compliance review snapshot</h1><p>Generated {generatedAt}</p></div></header>
      <p className="report-disclaimer">Human review required. This snapshot is based only on information saved in NIYAM and reviewed rule records currently available in the catalog. It does not certify compliance, establish legal obligations, or replace advice from a qualified professional.</p>
      <section><h2>Facility profile</h2><dl className="report-facts">
        <div><dt>Facility</dt><dd>{facility.name}</dd></div>
        <div><dt>Type</dt><dd>{facility.facility_type}</dd></div>
        <div><dt>Location</dt><dd>{[facility.district,facility.city,facility.state].filter(Boolean).join(', ')}</dd></div>
        <div><dt>Ownership</dt><dd>{facility.ownership_type??'Not provided'}</dd></div>
        <div><dt>Bed capacity</dt><dd>{facility.bed_capacity??'Not provided'}</dd></div>
      </dl></section>
      <section><h2>Workspace records</h2><p>{documents.length} uploaded PDF(s); {assessments.length} assessment record(s).</p><p>Document categories: {documentCategories.length?documentCategories.join(', '):'None recorded'}. Uploaded files are not treated as verified evidence for any requirement.</p></section>
      <section><h2>Rule applicability results</h2>{requirements.length?requirements.map(item=><div className="report-requirement" key={item.requirement_id??item.title}>
        <h3>{item.title??'Unnamed requirement'} <span>{item.status.replaceAll('_',' ')}</span></h3>
        <p>{item.reason}</p>
        <p>{[item.jurisdiction,item.issuing_authority,item.provision_reference].filter(Boolean).join(' · ')}</p>
        {item.source.url&&<p>Source: {item.source.title??item.source.url} — {item.source.url}</p>}
        <strong>Human review required</strong>
      </div>):<p>No reviewed requirements are available for this facility. This does not mean the facility has no regulatory obligations.</p>}</section>
      <section><h2>Assessment records</h2>{assessments.length?<ul>{assessments.map(item=><li key={item.id}>{item.assessment_name} — {item.assessment_status}; {item.overall_progress}% recorded progress</li>)}</ul>:<p>No assessment records have been created.</p>}</section>
    </article>}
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
