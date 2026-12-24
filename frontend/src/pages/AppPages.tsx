import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, Bell, Building2, CircleAlert,
  Clock3, FileCheck2, FolderOpen,
  Search, UploadCloud, Trash2, Eye
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { Brand } from '../components/Brand'
import { ThemeControl } from '../components/ThemeControl'
import { facilityService } from '../services/facilityService'
import { documentService, MAX_DOCUMENT_SIZE } from '../services/documentService'
import { assessmentService } from '../services/assessmentService'
import { authService } from '../services/authService'
import type { FacilityType, UploadedDocument } from '../types/database.types'

export function OnboardingPage() {
  const [step, setStep] = useState(1)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { session, facility, refreshFacility } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    name: '', facility_type: '' as FacilityType | '', state: '', city: '', address: '',
    registration_number: '', organisation_size: '', contact_name: '', contact_email: '',
    relevant_compliance_areas: [] as string[],
  })
  useEffect(() => {
    if (facility) navigate('/app', { replace: true })
  }, [facility, navigate])
  const setField = (key: string, value: string) => setForm(current => ({ ...current, [key]: value }))
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (step < 3) {
      setStep(step + 1)
      return
    }
    if (!session?.user.id || !form.facility_type) {
      setError('Your session or facility type is missing. Please sign in and complete the required fields.')
      return
    }
    setBusy(true)
    try {
      await facilityService.createOrUpdate({
        name: form.name.trim(),
        facility_type: form.facility_type,
        state: form.state.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        registration_number: form.registration_number.trim() || null,
        organisation_size: form.organisation_size,
        relevant_compliance_areas: form.relevant_compliance_areas,
        contact_name: form.contact_name.trim(),
        contact_email: form.contact_email.trim(),
      }, session.user.id)
      await refreshFacility()
      navigate('/app', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save your organisation. Your form entries have been kept; please retry.')
    } finally {
      setBusy(false)
    }
  }
  const switchAccount = async () => {
    setError('')
    try {
      await authService.signOut()
      navigate('/login', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign out. Please retry.')
    }
  }
  const areas = ['Clinical governance','Facility safety','Document control','Staff qualifications','Patient rights','Data privacy','Biomedical waste','Diagnostic quality']
  return (
    <div className="onboarding-page">
      <div className="onboarding-head">
        <Brand />
        <div className="onboarding-account">
          <ThemeControl compact showLabel />
          <span>{session?.user.email ?? 'Set up your organisation'}</span>
          {session?.user.email && <button type="button" className="button secondary small" onClick={switchAccount}>Switch account</button>}
        </div>
      </div>
      <div className="onboarding-progress"><span className={step >= 1 ? 'done' : ''}>1</span><i /><span className={step >= 2 ? 'done' : ''}>2</span><i /><span className={step >= 3 ? 'done' : ''}>3</span></div>
      <form className="onboarding-form" onSubmit={submit}>
        {step === 1 && <><div className="step-heading"><span>Step 1 of 3</span><h1>Organisation details</h1><p>Tell us about the healthcare facility you manage.</p></div><div className="form-grid">
          <label className="wide">Organisation name<input required value={form.name} onChange={e => setField('name',e.target.value)} placeholder="e.g. Akshaya Multispeciality Centre" /></label>
          <label>Organisation type<select required value={form.facility_type} onChange={e => setField('facility_type',e.target.value)}><option value="" disabled>Select type</option><option>Hospital</option><option>Clinic</option><option>Diagnostic laboratory</option><option>Pathology laboratory</option><option>Other healthcare facility</option></select></label>
          <label>Organisation size<select required value={form.organisation_size} onChange={e => setField('organisation_size',e.target.value)}><option value="" disabled>Select size</option><option>Small (1–20 staff)</option><option>Medium (21–100 staff)</option><option>Large (101–500 staff)</option><option>Enterprise (500+ staff)</option></select></label>
        </div></>}
        {step === 2 && <><div className="step-heading"><span>Step 2 of 3</span><h1>Location and registration</h1><p>Add facility location and registration details, where applicable.</p></div><div className="form-grid">
          <label>State<input required value={form.state} onChange={e => setField('state',e.target.value)} placeholder="West Bengal" /></label><label>City<input required value={form.city} onChange={e => setField('city',e.target.value)} placeholder="Kolkata" /></label>
          <label className="wide">Facility address<textarea required rows={3} value={form.address} onChange={e => setField('address',e.target.value)} placeholder="Street address, landmark, postal code" /></label>
          <label>Registration number (optional)<input value={form.registration_number} onChange={e => setField('registration_number',e.target.value)} placeholder="If applicable" /></label>
        </div></>}
        {step === 3 && <><div className="step-heading"><span>Step 3 of 3</span><h1>Contact and compliance areas</h1><p>Select areas you would like to organise for review.</p></div><div className="form-grid">
          <label>Contact name<input required value={form.contact_name} onChange={e => setField('contact_name',e.target.value)} placeholder="Full name" /></label><label>Contact email<input required type="email" value={form.contact_email} onChange={e => setField('contact_email',e.target.value)} placeholder="name@organisation.com" /></label>
          <fieldset className="wide"><legend>Relevant compliance areas</legend><div className="check-grid">{areas.map(x => <label key={x} className="check-option"><input type="checkbox" checked={form.relevant_compliance_areas.includes(x)} onChange={e => setForm(c => ({...c,relevant_compliance_areas:e.target.checked?[...c.relevant_compliance_areas,x]:c.relevant_compliance_areas.filter(item=>item!==x)}))} /><span>{x}</span></label>)}</div></fieldset>
        </div></>}
        {error && <p className="auth-feedback error" role="alert">{error}</p>}
        <div className="form-actions">{step > 1 && <button type="button" className="button secondary" onClick={() => setStep(step - 1)}>Back</button>}<button type="submit" className="button primary" disabled={busy}>{busy ? 'Saving…' : step === 3 ? 'Complete setup' : 'Continue'} <ArrowRight size={16} /></button></div>
      </form>
    </div>
  )
}

function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="page-actions"><ThemeControl compact />{action}<button className="icon-button notification" aria-label="Notifications"><Bell size={18} /><span /></button></div></div>
}

const dashboardMetricLinkClasses = 'metric-card text-inherit no-underline transition duration-200 hover:-translate-y-0.5 hover:border-teal-600 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'
const emptyActionLinkClasses = 'ms-1 inline-flex items-center gap-1 font-bold text-teal-700 no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700'

export function DashboardPage() {
  const { facility } = useAuth()
  const [documents,setDocuments] = useState<UploadedDocument[]>([])
  const [assessments,setAssessments] = useState<Awaited<ReturnType<typeof assessmentService.list>>>([])
  const [error,setError] = useState('')
  useEffect(() => {
    if (!facility) return
    void Promise.all([documentService.list(facility.id),assessmentService.list(facility.id)]).then(([docs,rows])=>{
      setDocuments(docs)
      setAssessments(rows)
    }).catch(caught=>setError(caught instanceof Error?caught.message:'Unable to load workspace data.'))
  },[facility])
  const pending = documents.filter(d=>d.review_status.toLowerCase()!=='reviewed').length
  return <div className="page">
    <PageHeader title={`Good morning, ${facility?.name ?? 'there'}`} subtitle="Your organisation's compliance workspace overview." />
    {error && <p className="auth-feedback error" role="alert">{error}</p>}
    <div className="overview-grid">
      <Link className={dashboardMetricLinkClasses} to="/app/documents"><div className="metric-icon teal"><FolderOpen /></div><div><span>Total documents</span><strong>{documents.length}</strong><small>Open your facility files</small></div></Link>
      <Link className={dashboardMetricLinkClasses} to="/app/documents?review=needs-review"><div className="metric-icon amber"><Clock3 /></div><div><span>Awaiting review</span><strong>{pending}</strong><small>Open the review queue</small></div></Link>
      <Link className={dashboardMetricLinkClasses} to="/app/assessments"><div className="metric-icon blue"><FileCheck2 /></div><div><span>Active assessments</span><strong>{assessments.length}</strong><small>Continue a human-led review</small></div></Link>
      <Link className={dashboardMetricLinkClasses} to="/app/organisation"><div className="metric-icon coral"><CircleAlert /></div><div><span>Organisation type</span><strong className="metric-type">{facility?.facility_type}</strong><small>{facility?.city}, {facility?.state}</small></div></Link>
    </div>
    <div className="dashboard-grid">
      <section className="panel assessment-panel"><div className="panel-head"><div><h2>Compliance assessment overview</h2><p>Demonstration progress across selected areas</p></div><Link to="/app/assessments">View all <ArrowRight size={14} /></Link></div>
        <div className="assessment-list">
          {assessments.length ? assessments.slice(0,4).map(row=><AssessmentRow key={row.id} title={row.assessment_name} count={row.assessment_status} progress={row.overall_progress} status={row.assessment_status}/>) : <p className="empty-state">No assessments yet. <Link className={emptyActionLinkClasses} to="/app/assessments">Create your first assessment <ArrowRight size={13}/></Link></p>}
        </div>
      </section>
      <section className="panel activity-panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest workspace updates</p></div></div>
        <div className="activity-list">
          {documents.length ? documents.slice(0,4).map(doc=><Activity key={doc.id} icon={<UploadCloud />} title={`${doc.file_name} uploaded`} meta={`${doc.review_status} · ${new Date(doc.uploaded_at).toLocaleDateString()}`}/>) : <p className="empty-state">No documents yet. <Link className={emptyActionLinkClasses} to="/app/documents">Upload your first PDF <ArrowRight size={13}/></Link></p>}
        </div>
      </section>
    </div>
  </div>
}
function AssessmentRow({ title, count, progress, status }: { title: string; count: string; progress: number; status: string }) {
  return <div className="assessment-row"><div className="assessment-name"><strong>{title}</strong><span>{count}</span></div><div className="row-progress"><div><span style={{ width: `${progress}%` }} /></div><strong>{progress}%</strong></div><span className="status-pill neutral">{status}</span></div>
}
function Activity({ icon, title, meta }: { icon: React.ReactNode; title: string; meta: string }) {
  return <div className="activity"><div>{icon}</div><p><strong>{title}</strong><span>{meta}</span></p></div>
}

export function OrganisationPage() {
  const { facility, session, refreshFacility } = useAuth()
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [form,setForm]=useState(()=>({name:facility?.name??'',facility_type:facility?.facility_type??'' as FacilityType,state:facility?.state??'',city:facility?.city??'',address:facility?.address??'',registration_number:facility?.registration_number??'',organisation_size:facility?.organisation_size??'',relevant_compliance_areas:facility?.relevant_compliance_areas??[] as string[],contact_name:facility?.contact_name??'',contact_email:facility?.contact_email??''}))
  const save=async()=>{
    if(!session?.user.id)return
    setBusy(true);setFeedback('')
    try{await facilityService.createOrUpdate({...form,registration_number:form.registration_number||null},session.user.id);await refreshFacility();setFeedback('Organisation profile saved.')}
    catch(caught){setFeedback(caught instanceof Error?caught.message:'Unable to save organisation profile.')}
    finally{setBusy(false)}
  }
  const setField=(key:string,value:string)=>setForm(current=>({...current,[key]:value}))
  return <div className="page"><PageHeader title="Organisation" subtitle="Manage your organisation profile and facility details." action={<button className="button primary" onClick={save} disabled={busy||!facility}>{busy?'Saving…':'Save changes'}</button>} />
    {feedback&&<p className={feedback.includes('saved')?'auth-feedback success':'auth-feedback error'} role="status">{feedback}</p>}
    <div className="settings-layout"><aside className="profile-card"><div className="organisation-avatar"><Building2 /></div><h2>{facility?.name}</h2><p>{facility?.facility_type} · {facility?.city}, {facility?.state}</p><span className="status-pill success">Profile active</span></aside>
      <section className="panel settings-panel"><div className="panel-head"><h2>Organisation information</h2></div><div className="form-grid settings-form">
        <label>Organisation name<input value={form.name} onChange={e=>setField('name',e.target.value)} /></label><label>Organisation type<select value={form.facility_type} onChange={e=>setField('facility_type',e.target.value)}>{['Hospital','Clinic','Diagnostic laboratory','Pathology laboratory','Other healthcare facility'].map(type=><option key={type}>{type}</option>)}</select></label>
        <label>State<input value={form.state} onChange={e=>setField('state',e.target.value)} /></label><label>City<input value={form.city} onChange={e=>setField('city',e.target.value)} /></label>
        <label className="wide">Facility address<textarea rows={3} value={form.address} onChange={e=>setField('address',e.target.value)} /></label>
        <label>Registration number<input value={form.registration_number} onChange={e=>setField('registration_number',e.target.value)} /></label><label>Organisation size<input value={form.organisation_size} onChange={e=>setField('organisation_size',e.target.value)} /></label>
      </div></section></div>
  </div>
}

export function DocumentsPage() {
  const [query, setQuery] = useState('')
  const [searchParams,setSearchParams] = useSearchParams()
  const { facility, session } = useAuth()
  const inputRef=useRef<HTMLInputElement>(null)
  const [docs,setDocs]=useState<UploadedDocument[]>([])
  const [category,setCategory]=useState('Facility administration')
  const [filter,setFilter]=useState('All categories')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [dragging,setDragging]=useState(false)
  const fetchDocs=useCallback(()=>facility?documentService.list(facility.id):Promise.resolve([]),[facility])
  useEffect(()=>{
    let active=true
    void fetchDocs().then(data=>{if(active)setDocs(data)}).catch(caught=>{if(active)setError(caught instanceof Error?caught.message:'Unable to load documents.')})
    return()=>{active=false}
  },[fetchDocs])
  const upload=async(file?:File)=>{
    if(!file||!facility||!session?.user.id)return
    setError('');setMessage('');setBusy(true)
    try{const uploaded=await documentService.upload(file,facility.id,session.user.id,category);setDocs(current=>[uploaded,...current]);setMessage(`${file.name} uploaded successfully.`)}
    catch(caught){setError(caught instanceof Error?caught.message:'Upload failed. Please retry.')}
    finally{setBusy(false);if(inputRef.current)inputRef.current.value=''}
  }
  const preview=async(doc:UploadedDocument)=>{
    const previewWindow=window.open('about:blank','_blank')
    if(!previewWindow){setError('Allow pop-ups to open the secure document preview.');return}
    previewWindow.opener=null
    try{const url=await documentService.signedPreview(doc.storage_path);previewWindow.location.replace(url)}
    catch(caught){previewWindow.close();setError(caught instanceof Error?caught.message:'Unable to create a secure preview link.')}
  }
  const remove=async(doc:UploadedDocument)=>{
    if(!window.confirm(`Delete ${doc.file_name}? This removes the private file and its metadata.`))return
    setError('');setMessage('')
    try{await documentService.delete(doc);setDocs(current=>current.filter(item=>item.id!==doc.id));setMessage('Document deleted.')}
    catch(caught){setError(caught instanceof Error?caught.message:'Unable to delete document.')}
  }
  const categories=['Facility administration','Facility safety','Clinical governance','Staff qualifications','Biomedical waste','Other']
  const reviewFilter=searchParams.get('review')==='reviewed'?'reviewed':searchParams.get('review')==='needs-review'?'needs-review':'all'
  const setReviewFilter=(value:string)=>{
    const next=new URLSearchParams(searchParams)
    if(value==='all')next.delete('review')
    else next.set('review',value)
    setSearchParams(next,{replace:true})
  }
  const visibleDocs=docs.filter(doc=>{
    const reviewed=doc.review_status.toLowerCase()==='reviewed'
    const matchesReview=reviewFilter==='all'||(reviewFilter==='reviewed'?reviewed:!reviewed)
    return doc.file_name.toLowerCase().includes(query.toLowerCase())&&(filter==='All categories'||doc.document_category===filter)&&matchesReview
  })
  return <div className="page"><PageHeader title="Documents" subtitle="Manage compliance evidence and source files." action={<button className="button primary" onClick={()=>inputRef.current?.click()} disabled={busy}><UploadCloud size={16} /> Upload PDF</button>} />
    <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={e=>void upload(e.target.files?.[0])}/>
    <div className={`upload-zone ${dragging?'dragging':''}`} onDragOver={e=>{e.preventDefault();setDragging(true)}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);void upload(e.dataTransfer.files[0])}} onClick={()=>inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')inputRef.current?.click()}}><div><UploadCloud /></div><strong>{busy?'Uploading securely…':<>Drop PDF here or <span>browse</span></>}</strong><p>PDF only · Maximum {Math.floor(MAX_DOCUMENT_SIZE/1024/1024)} MB · Private storage</p>{busy&&<div className="upload-progress"><span/></div>}</div>
    {error&&<p className="auth-feedback error" role="alert">{error}</p>}{message&&<p className="auth-feedback success" role="status">{message}</p>}
    <section className="panel document-panel"><div className="table-toolbar"><div className="search-box"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search documents" /></div><label className="document-category">Upload category<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(option=><option key={option}>{option}</option>)}</select></label><label className="document-category">Filter category<select value={filter} onChange={e=>setFilter(e.target.value)}><option>All categories</option>{categories.map(option=><option key={option}>{option}</option>)}</select></label><label className="document-category">Review status<select value={reviewFilter} onChange={e=>setReviewFilter(e.target.value)}><option value="all">All statuses</option><option value="needs-review">Needs review</option><option value="reviewed">Reviewed</option></select></label></div>
      <div className="document-table">
      <div className="table-row table-head"><span>Document</span><span>Category</span><span>Upload date</span><span>Uploader</span><span>Status</span><span /></div>
      {visibleDocs.map(doc=><div className="table-row" key={doc.id}><span className="doc-name"><i className="file-type pdf">PDF</i><strong>{doc.file_name}</strong></span><span>{doc.document_category}</span><span>{new Date(doc.uploaded_at).toLocaleDateString()}</span><span>{doc.uploaded_by===session?.user.id?'You':'Facility member'}</span><span><b className={`status-pill ${doc.review_status.toLowerCase()==='reviewed'?'success':'neutral'}`}>{doc.processing_status} · {doc.review_status}</b></span><span className="document-actions"><button className="icon-button" aria-label={`Preview ${doc.file_name}`} onClick={()=>void preview(doc)}><Eye size={16}/></button><button className="icon-button" aria-label={`Delete ${doc.file_name}`} onClick={()=>void remove(doc)}><Trash2 size={16}/></button></span></div>)}
      {!visibleDocs.length&&<p className="empty-state">{docs.length?'No documents match your search.':'No documents uploaded yet. Upload a PDF to get started.'}</p>}
      </div>
    </section>
  </div>
}
