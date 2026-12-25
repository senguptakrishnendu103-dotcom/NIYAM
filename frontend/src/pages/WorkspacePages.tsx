import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Download, FileText, Link2, Send, Trash2 } from 'lucide-react'
import { Brand } from '../components/Brand'
import { LoadingIndicator } from '../components/LoadingIndicator'
import { ThemeControl } from '../components/ThemeControl'
import { ThemeSwitch } from '../components/ThemeSwitch'
import { Button } from '../components/ui/button'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../hooks/useTheme'
import { assessmentService } from '../services/assessmentService'
import { api } from '../services/api'
import { complianceService } from '../services/complianceService'
import { documentService } from '../services/documentService'
import { evidenceService } from '../services/evidenceService'
import type { ComplianceEvidenceLink } from '../services/evidenceService'
import { profileService } from '../services/profileService'
import { supabaseConfigured } from '../lib/supabase'
import { evidenceExpiryState } from '../lib/evidenceExpiry'
import type { FacilityAssessment } from '../services/assessmentService'
import type { WorkspaceAssistantCitation } from '../types/compliance.types'
import type { UploadedDocument } from '../types/database.types'

function PageHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="page-actions"><ThemeControl compact />{action}</div></div>
}

function evidenceFailureMessage(caught: unknown): string {
  const details = typeof caught === 'object' && caught !== null
    ? caught as Record<string, unknown>
    : {}
  const code = typeof details.code === 'string' ? details.code : ''
  const message = typeof details.message === 'string' ? details.message : ''
  const isMissingTable = code === 'PGRST205' || code === '42P01'
    || (/compliance_evidence_links/i.test(message) && /not found|does not exist|schema cache/i.test(message))
  if (isMissingTable) {
    return 'Evidence links are not set up in Supabase yet. Run database/migrations/006_compliance_evidence_links.sql in the Supabase SQL Editor after migration 005, then reload this page.'
  }
  const mentionsNewColumns = /expiry_date|review_notes/i.test(message)
  if (code === 'PGRST204' || code === '42703' || (mentionsNewColumns && /column|schema cache/i.test(message))) {
    return 'Evidence expiry dates and review notes are not set up in Supabase yet. Run database/migrations/008_evidence_expiry_and_notes.sql in the Supabase SQL Editor, then reload this page.'
  }
  if (message.trim()) return message
  return 'Unable to load or update evidence links. Check the Supabase connection and try again.'
}

interface EvidenceReviewDetails {
  expiryDate: string | null
  reviewNotes: string | null
}

function EvidenceLinkRow({
  link,
  fileName,
  busy,
  onReview,
  onSaveDetails,
  onUnlink,
}: {
  link: ComplianceEvidenceLink
  fileName: string
  busy: boolean
  onReview: (link: ComplianceEvidenceLink, status: 'reviewed' | 'needs_follow_up', details: EvidenceReviewDetails) => Promise<void>
  onSaveDetails: (link: ComplianceEvidenceLink, details: EvidenceReviewDetails) => Promise<void>
  onUnlink: (link: ComplianceEvidenceLink) => Promise<void>
}) {
  const [expiryDate, setExpiryDate] = useState(link.expiry_date ?? '')
  const [reviewNotes, setReviewNotes] = useState(link.review_notes ?? '')
  const reviewLabel = link.review_status === 'reviewed' ? 'Reviewed by facility' : link.review_status === 'needs_follow_up' ? 'Needs follow-up' : 'Awaiting facility review'
  const expiry = evidenceExpiryState(link.expiry_date)
  const details: EvidenceReviewDetails = {
    expiryDate: expiryDate || null,
    reviewNotes: reviewNotes || null,
  }
  return <li className="evidence-link-item">
    <div className="evidence-link-summary">
      <strong>{fileName}</strong>
      <span className={`status-pill ${link.review_status === 'reviewed' ? 'success' : link.review_status === 'needs_follow_up' ? 'warning' : 'neutral'}`}>{reviewLabel}</span>
      {expiry && <span className={`status-pill ${expiry.className}`}>{expiry.label}</span>}
    </div>
    {link.review_notes && <small className="evidence-note">Note: {link.review_notes}</small>}
    <div className="evidence-meta-fields">
      <label>Expiry date<input type="date" value={expiryDate} onChange={event => setExpiryDate(event.target.value)} aria-label={`Expiry date for ${fileName}`} /></label>
      <label>Review note<input value={reviewNotes} maxLength={1000} onChange={event => setReviewNotes(event.target.value)} placeholder="Optional note for your team" aria-label={`Review note for ${fileName}`} /></label>
      <button className="button secondary small" onClick={() => void onSaveDetails(link, details)} disabled={busy}>Save details</button>
    </div>
    <div className="evidence-link-actions">
      {link.review_status !== 'reviewed' && <button className="button secondary small" onClick={() => void onReview(link, 'reviewed', details)} disabled={busy}>Mark reviewed</button>}
      {link.review_status !== 'needs_follow_up' && <button className="button secondary small" onClick={() => void onReview(link, 'needs_follow_up', details)} disabled={busy}>Flag follow-up</button>}
      <button className="icon-button" aria-label={`Remove ${fileName} evidence link`} onClick={() => void onUnlink(link)} disabled={busy}><Trash2 size={14}/></button>
    </div>
  </li>
}

export function AssessmentsPage() {
  const { facility, session } = useAuth()
  const [rows,setRows]=useState<FacilityAssessment[]>([])
  const [requirements,setRequirements]=useState<Awaited<ReturnType<typeof complianceService.listFacilityRequirements>>>([])
  const [documents,setDocuments]=useState<UploadedDocument[]>([])
  const [evidenceLinks,setEvidenceLinks]=useState<ComplianceEvidenceLink[]>([])
  const [selectedEvidence,setSelectedEvidence]=useState<Record<string,string>>({})
  const [evidenceBusy,setEvidenceBusy]=useState('')
  const [evidenceError,setEvidenceError]=useState('')
  const [evidenceMessage,setEvidenceMessage]=useState('')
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
  useEffect(()=>{
    if(!facility)return
    let active=true
    void Promise.all([documentService.list(facility.id),evidenceService.list(facility.id)])
      .then(([documentRows,links])=>{if(active){setDocuments(documentRows);setEvidenceLinks(links)}})
      .catch(caught=>{if(active)setEvidenceError(evidenceFailureMessage(caught))})
    return()=>{active=false}
  },[facility])
  const load=async()=>setRows(await fetchRows())
  const create=async()=>{
    if(!facility||!session?.user.id||!name.trim())return
    setBusy(true);setError('')
    try{await assessmentService.create(facility.id,name.trim());setName('');await load()}
    catch(caught){setError(caught instanceof Error?caught.message:'Unable to create assessment.')}
    finally{setBusy(false)}
  }
  const evidenceKey=(requirementId:string,label:string)=>`${requirementId}::${label}`
  const linkEvidence=async(requirementId:string,label:string)=>{
    const documentId=selectedEvidence[evidenceKey(requirementId,label)]
    if(!facility||!session?.user.id||!documentId)return
    setEvidenceBusy(evidenceKey(requirementId,label));setEvidenceError('');setEvidenceMessage('')
    try{
      const link=await evidenceService.link({facilityId:facility.id,requirementId,evidenceLabel:label,documentId,userId:session.user.id})
      setEvidenceLinks(current=>[link,...current]);setEvidenceMessage('PDF linked to this evidence item. It still needs human review.')
    }catch(caught){setEvidenceError(evidenceFailureMessage(caught))}
    finally{setEvidenceBusy('')}
  }
  const unlinkEvidence=async(link:ComplianceEvidenceLink)=>{
    setEvidenceBusy(link.id);setEvidenceError('');setEvidenceMessage('')
    try{await evidenceService.unlink(link.id);setEvidenceLinks(current=>current.filter(item=>item.id!==link.id));setEvidenceMessage('Evidence link removed.')}
    catch(caught){setEvidenceError(evidenceFailureMessage(caught))}
    finally{setEvidenceBusy('')}
  }
  const reviewEvidence=async(link:ComplianceEvidenceLink,status:'reviewed'|'needs_follow_up',details:EvidenceReviewDetails)=>{
    if(!session?.user.id)return
    setEvidenceBusy(link.id);setEvidenceError('');setEvidenceMessage('')
    try{
      const updated=await evidenceService.review(link.id,status,session.user.id,details)
      setEvidenceLinks(current=>current.map(item=>item.id===updated.id?updated:item))
      setEvidenceMessage(status==='reviewed'?'Evidence item marked reviewed by your facility team.':'Evidence item flagged for follow-up.')
    }catch(caught){setEvidenceError(evidenceFailureMessage(caught))}
    finally{setEvidenceBusy('')}
  }
  const saveEvidenceDetails=async(link:ComplianceEvidenceLink,details:EvidenceReviewDetails)=>{
    setEvidenceBusy(link.id);setEvidenceError('');setEvidenceMessage('')
    try{
      const updated=await evidenceService.updateDetails(link.id,details)
      setEvidenceLinks(current=>current.map(item=>item.id===updated.id?updated:item))
      setEvidenceMessage('Evidence details saved. Expiry dates are tracked for planning only and do not confirm compliance.')
    }catch(caught){setEvidenceError(evidenceFailureMessage(caught))}
    finally{setEvidenceBusy('')}
  }
  const applicableRequirements=requirements.filter(item=>item.status==='APPLICABLE'&&item.requirement_id)
  const evidenceSlots=applicableRequirements.reduce((total,item)=>total+item.required_supporting_documents.length,0)
  const linkedSlots=applicableRequirements.reduce((total,item)=>total+item.required_supporting_documents.filter(label=>evidenceLinks.some(link=>link.requirement_id===item.requirement_id&&link.evidence_label===label)).length,0)
  const activeLinks=evidenceLinks.filter(link=>applicableRequirements.some(item=>item.requirement_id===link.requirement_id))
  const pendingReviewLinks=activeLinks.filter(link=>link.review_status==='pending_review').length
  const expiredLinks=activeLinks.filter(link=>evidenceExpiryState(link.expiry_date)?.className==='danger').length
  const expiringSoonLinks=activeLinks.filter(link=>evidenceExpiryState(link.expiry_date)?.className==='warning').length
  return <div className="page">
    <PageHeader title="Compliance Assessments" subtitle="Structured review workspaces for your organisation." />
    <div className="demo-banner"><span className="status-pill neutral">{supabaseConfigured?'SUPABASE DATA':'SETUP REQUIRED'}</span><p>Rule matches are preliminary, source-linked recommendations. A qualified human must review every result; NIYAM does not make legal compliance decisions.</p></div>
    {error&&<p className="auth-feedback error" role="alert">{error}</p>}
    {requirementsError&&<p className="auth-feedback error" role="alert">Unable to load the applicability checklist: {requirementsError}</p>}
    {evidenceError&&<p className="auth-feedback error" role="alert">{evidenceError}</p>}
    {evidenceMessage&&<p className="auth-feedback success" role="status">{evidenceMessage}</p>}
    {!requirementsLoading&&applicableRequirements.length>0&&<section className="panel findings-panel">
      <div className="panel-head"><div><h2>Evidence coverage</h2><p>{linkedSlots} of {evidenceSlots} supporting document types have a PDF linked. {pendingReviewLinks} linked file(s) await facility review. {expiredLinks>0&&`${expiredLinks} linked file(s) are past their recorded expiry date. `}{expiringSoonLinks>0&&`${expiringSoonLinks} expire within 30 days. `}Expiry dates are planning aids; a facility review does not establish legal compliance.</p></div><span className={`status-pill ${linkedSlots===evidenceSlots?'success':'warning'}`}>{Math.max(0,evidenceSlots-linkedSlots)} to link</span></div>
    </section>}
    <section className="panel findings-panel">
      <div className="panel-head"><div><h2>Rule applicability checklist</h2><p>Draft items are shown for preparation only; a qualified reviewer must verify them before they are treated as requirements.</p></div></div>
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
            {item.description&&<p>{item.description}</p>}
            <p>{item.reason}</p>
            <small>{[item.jurisdiction,item.issuing_authority,item.provision_reference].filter(Boolean).join(' · ')}</small>
            {item.source?.url&&<p><a href={item.source.url} target="_blank" rel="noreferrer">Official source: {item.source.title??item.source.url}</a>{item.source.last_verified_at&&` · Verified ${new Date(item.source.last_verified_at).toLocaleDateString()}`}</p>}
            {item.required_supporting_documents.length>0&&item.status!=='APPLICABLE'&&<div>
              <strong>{item.status==='NEEDS_RESEARCH'?'Candidate documents to confirm':'Supporting documents'}</strong>
              <ul className="list-disc pl-5">{item.required_supporting_documents.map(document=><li key={document}>{document}</li>)}</ul>
              {item.status==='NEEDS_RESEARCH'&&<small>Draft list only; confirm it with the authority before relying on it.</small>}
            </div>}
            {item.status==='APPLICABLE'&&item.requirement_id&&item.required_supporting_documents.length>0&&<div className="evidence-links">
              <strong>Supporting evidence · human review required</strong>
              <p className="field-hint">Link relevant facility PDFs to each listed evidence type. Linking a file does not confirm that it satisfies the requirement.</p>
              {item.required_supporting_documents.map(label=>{
                const key=evidenceKey(item.requirement_id!,label)
                const links=evidenceLinks.filter(link=>link.requirement_id===item.requirement_id&&link.evidence_label===label)
                return <div className="evidence-link-row" key={label}>
                  <div><strong>{label}</strong>{links.length>0?<ul>{links.map(link=>{
                    const document=documents.find(doc=>doc.id===link.uploaded_document_id)
                    return <EvidenceLinkRow
                      key={`${link.id}:${link.expiry_date ?? ''}:${link.review_notes ?? ''}`}
                      link={link}
                      fileName={document?.file_name??'Linked PDF'}
                      busy={Boolean(evidenceBusy)}
                      onReview={reviewEvidence}
                      onSaveDetails={saveEvidenceDetails}
                      onUnlink={unlinkEvidence}
                    />
                  })}</ul>:<small>No PDF linked yet</small>}</div>
                  <div className="page-actions"><select aria-label={`Choose a PDF for ${label}`} value={selectedEvidence[key]??''} onChange={event=>setSelectedEvidence(current=>({...current,[key]:event.target.value}))}><option value="">Choose uploaded PDF</option>{documents.map(document=><option key={document.id} value={document.id}>{document.file_name}</option>)}</select><button className="button secondary small" onClick={()=>void linkEvidence(item.requirement_id!,label)} disabled={!selectedEvidence[key]||Boolean(evidenceBusy)}><Link2 size={14}/>{evidenceBusy===key?'Linking…':'Link PDF'}</button></div>
                </div>
              })}
              {documents.length===0&&<p className="empty-state">Upload a facility PDF in Documents before linking evidence.</p>}
            </div>}
            <div className="page-actions">
              {item.official_application_url&&<a className="text-link" href={item.official_application_url} target="_blank" rel="noreferrer">Official application</a>}
              {item.official_proforma_url&&<a className="text-link" href={item.official_proforma_url} target="_blank" rel="noreferrer">Official form</a>}
              {item.verification_url&&<a className="text-link" href={item.verification_url} target="_blank" rel="noreferrer">Verify</a>}
            </div>
          </div></div>
          <span className={`status-pill ${statusClass}`}>{statusLabel}{item.human_review_required?' · Human review':''}</span>
        </article>
      }):<p className="empty-state">No checklist entries match this facility's location and type yet. This does not mean the facility has no regulatory obligations. If you expected the West Bengal diagnostic-laboratory draft checklist, confirm migration 005 has been run; those candidate items still require authorised review.</p>}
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

const assistantPrompts = [
  'What evidence is missing?',
  'What evidence is expiring soon?',
  'How should I prepare for review?',
  'Summarise this assessment',
]

interface AssistantMessage {
  role: 'assistant' | 'user'
  text: string
  citations?: WorkspaceAssistantCitation[]
  disclaimer?: string
}

const initialAssistantMessage: AssistantMessage = {
  role: 'assistant',
  text: 'Ask about your saved compliance workspace. Answers are assembled from reviewed catalog entries, evidence links, document metadata and assessment records. No generative model is called and no citation is invented.',
}

const assistantStatusLabels: Record<string, string> = {
  APPLICABLE: 'Potential match',
  NOT_APPLICABLE: 'No match in this rule',
  NEEDS_INFORMATION: 'Needs facility details',
  NEEDS_RESEARCH: 'Needs source review',
}

function citationStatusLabel(status: string): string {
  return assistantStatusLabels[status] ?? status.replaceAll('_', ' ')
}

function AssistantCitations({ citations }: { citations: WorkspaceAssistantCitation[] }) {
  if (!citations.length) return null
  return <div className="citation-list">
    <strong className="citation-heading">Grounded in</strong>
    {citations.map((citation, index) => <div className="citation-item" key={`${citation.kind}-${citation.id ?? citation.title}-${index}`}>
      <div className="citation-title">
        <span>{citation.title}</span>
        {citation.status && <span className={`status-pill ${citation.status === 'APPLICABLE' ? 'success' : citation.status === 'NEEDS_INFORMATION' ? 'warning' : 'neutral'}`}>{citationStatusLabel(citation.status)}</span>}
      </div>
      {citation.detail && <small>{citation.detail}</small>}
      {citation.source_url
        ? <a href={citation.source_url} target="_blank" rel="noreferrer">{citation.source_title ?? 'Official source'}</a>
        : citation.source_title && <small>{citation.source_title}</small>}
      {citation.last_verified_at && <small>Verified {new Date(citation.last_verified_at).toLocaleDateString()}</small>}
    </div>)}
  </div>
}

export function AssistantPage() {
  const { facility } = useAuth()
  const [messages,setMessages]=useState<AssistantMessage[]>([initialAssistantMessage])
  const [input,setInput]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const send = async (text = input) => {
    const question = text.trim()
    if (!question || busy) return
    if (!facility) {
      setError('Facility details are still loading. Try again in a moment.')
      return
    }
    setMessages(current=>[...current,{role:'user',text:question}])
    setInput('')
    setBusy(true)
    setError('')
    try {
      const response = await api.queryWorkspaceAssistant(facility.id, question)
      setMessages(current=>[...current,{
        role:'assistant',
        text:response.answer,
        citations:response.citations,
        disclaimer:response.disclaimer,
      }])
    } catch(caught) {
      setError(caught instanceof Error?caught.message:'Unable to query the workspace assistant.')
    } finally {
      setBusy(false)
    }
  }
  const reset = () => {
    setMessages([initialAssistantMessage])
    setError('')
  }
  return <div className="page assistant-page"><PageHeader title="Workspace Assistant" subtitle="Ask questions grounded only in saved workspace records and reviewed catalog entries." />
    <div className="demo-banner"><span className="status-pill neutral">SOURCE-GROUNDED</span><p>Answers are deterministic lookups over saved NIYAM records and reviewed catalog entries. No generative model is called, no external source is searched, and every result requires human review.</p></div>
    <div className="assistant-layout"><aside className="panel conversations"><div className="panel-head"><h2>Quick prompts</h2><button className="icon-button" aria-label="Start a new conversation" onClick={reset}>+</button></div>{assistantPrompts.map(prompt=><button className="conversation" key={prompt} disabled={busy} onClick={()=>void send(prompt)}><span>{prompt}</span><small>Ask the workspace</small></button>)}</aside>
      <section className="chat-panel"><div className="chat-head"><div><strong>NIYAM workspace assistant</strong><span><i className="grounded" /> Grounded in saved records</span></div><button className="button secondary small" onClick={reset} disabled={busy}>Clear chat</button></div>
        <div className="chat-messages">{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><div className="message-avatar">{m.role==='assistant'?'N':'AS'}</div><div><p>{m.text}</p>{m.role==='assistant'&&m.citations&&m.citations.length>0&&<AssistantCitations citations={m.citations}/>} {m.role==='assistant'&&m.disclaimer&&<div className="source-note"><FileText size={14}/><span>{m.disclaimer}</span></div>}</div></div>)}{busy&&<div className="message assistant"><div className="message-avatar">N</div><div><p>Checking saved records and reviewed catalog entries…</p></div></div>}</div>
        {error&&<p className="auth-feedback error assistant-feedback" role="alert">{error}</p>}
        {messages.length===1&&<div className="suggestions">{assistantPrompts.map(q=><button key={q} disabled={busy} onClick={()=>void send(q)}>{q}<ArrowRight size={14}/></button>)}</div>}
        <form className="chat-input" onSubmit={e=>{e.preventDefault();void send()}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask about your compliance workspace..." disabled={busy}/><button type="submit" aria-label="Send message" disabled={busy||!input.trim()}><Send size={18}/></button></form>
      </section>
    </div>
  </div>
}

export function ReportsPage() {
  const { facility } = useAuth()
  const [assessments,setAssessments]=useState<FacilityAssessment[]>([])
  const [documents,setDocuments]=useState<UploadedDocument[]>([])
  const [requirements,setRequirements]=useState<Awaited<ReturnType<typeof complianceService.listFacilityRequirements>>>([])
  const [evidenceLinks,setEvidenceLinks]=useState<ComplianceEvidenceLink[]>([])
  const [generatedAt,setGeneratedAt]=useState('')
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const load=useCallback(async()=>{
    if(!facility)return null
    const [assessmentRows,documentRows,requirementRows,evidenceRows]=await Promise.all([
      assessmentService.list(facility.id),
      documentService.list(facility.id),
      complianceService.listFacilityRequirements(facility.id),
      evidenceService.list(facility.id),
    ])
    return {assessmentRows,documentRows,requirementRows,evidenceRows,generatedAt:new Date().toLocaleString()}
  },[facility])
  useEffect(()=>{
    let active=true
    void load().then(data=>{
      if(active&&data){
        setAssessments(data.assessmentRows)
        setDocuments(data.documentRows)
        setRequirements(data.requirementRows)
        setEvidenceLinks(data.evidenceRows)
        setGeneratedAt(data.generatedAt)
      }
    }).catch(caught=>{if(active)setError(caught instanceof Error?caught.message:'Unable to load report data.')}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[load])
  const documentCategories=[...new Set(documents.map(document=>document.document_category))]
  const evidenceReviewLabel=(status:ComplianceEvidenceLink['review_status']) => status==='reviewed'?'Reviewed by facility':status==='needs_follow_up'?'Needs follow-up':'Awaiting facility review'
  const expiredEvidenceCount=evidenceLinks.filter(link=>evidenceExpiryState(link.expiry_date)?.className==='danger').length
  const expiringEvidenceCount=evidenceLinks.filter(link=>evidenceExpiryState(link.expiry_date)?.className==='warning').length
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
      <section><h2>Evidence links</h2>
        {evidenceLinks.length
          ? <><p>{evidenceLinks.length} linked facility evidence record(s); {expiredEvidenceCount} past the recorded expiry date and {expiringEvidenceCount} expiring within 30 days. Expiry dates are facility-entered planning metadata and are not verified legal expiry dates.</p>
            <ul>{evidenceLinks.map(link=>{
              const document=documents.find(item=>item.id===link.uploaded_document_id)
              const requirement=requirements.find(item=>item.requirement_id===link.requirement_id)
              const expiry=evidenceExpiryState(link.expiry_date)
              return <li key={link.id}>{document?.file_name??'Linked PDF'} → {requirement?.title??link.requirement_id} · {link.evidence_label} · {evidenceReviewLabel(link.review_status)} · {expiry?expiry.label:'No expiry recorded'}{link.review_notes?` · Note: ${link.review_notes}`:''}</li>
            })}</ul>
          </>
          : <p>No facility evidence links have been recorded. Linking a PDF does not establish compliance.</p>}
      </section>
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
