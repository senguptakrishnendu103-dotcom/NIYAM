import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, FileCheck2, Plus, RotateCcw } from 'lucide-react'
import { LoadingIndicator } from '../components/LoadingIndicator'
import { ThemeControl } from '../components/ThemeControl'
import { useAuth } from '../hooks/useAuth'
import { regulatoryService } from '../services/regulatoryService'
import { commaList, lineList, parseJsonObject, statusClass, statusLabel } from '../lib/regulatory'
import type {
  RegulatoryAuditLog,
  RegulatoryAuthority,
  RegulatoryRequirement,
  RegulatoryRuleVersion,
  RegulatorySource,
  RegulatorySourceType,
  ReviewerAccess,
} from '../types/regulatory.types'

type Tab = 'sources' | 'requirements' | 'audit'

const sourceTypes: RegulatorySourceType[] = ['act', 'rule', 'regulation', 'guidance', 'portal', 'form', 'other']

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

function SourceCreateForm({
  authorities,
  onCreated,
  onError,
  onMessage,
}: {
  authorities: RegulatoryAuthority[]
  onCreated: (source: RegulatorySource) => void
  onError: (message: string) => void
  onMessage: (message: string) => void
}) {
  const [title, setTitle] = useState('')
  const [issuingAuthority, setIssuingAuthority] = useState('')
  const [url, setUrl] = useState('')
  const [jurisdiction, setJurisdiction] = useState('')
  const [sourceType, setSourceType] = useState<RegulatorySourceType>('guidance')
  const [authorityId, setAuthorityId] = useState('')
  const [version, setVersion] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !url.trim() || !jurisdiction.trim()) return
    setBusy(true)
    onError('')
    onMessage('')
    try {
      const source = await regulatoryService.createSource({
        title: title.trim(),
        official_source_url: url.trim(),
        jurisdiction: jurisdiction.trim(),
        source_type: sourceType,
        ...(issuingAuthority.trim() ? { issuing_authority: issuingAuthority.trim() } : {}),
        ...(authorityId ? { authority_id: authorityId } : {}),
        ...(version.trim() ? { version: version.trim() } : {}),
        ...(notes.trim() ? { source_notes: notes.trim() } : {}),
      })
      onCreated(source)
      setTitle('')
      setIssuingAuthority('')
      setUrl('')
      setJurisdiction('')
      setSourceType('guidance')
      setAuthorityId('')
      setVersion('')
      setNotes('')
      onMessage('Official source created. It starts unverified and needs authorised review before requirements can use it.')
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to create the regulatory source.'))
    } finally {
      setBusy(false)
    }
  }

  return <form className="reviewer-form" onSubmit={event => void submit(event)}>
    <h3><Plus size={15}/> Add official source</h3>
    <div className="reviewer-form-grid">
      <label>Title<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={300}/></label>
      <label>Official URL<input type="url" value={url} onChange={event => setUrl(event.target.value)} required placeholder="https://"/></label>
      <label>Jurisdiction<input value={jurisdiction} onChange={event => setJurisdiction(event.target.value)} required placeholder="West Bengal / India"/></label>
      <label>Source type<select value={sourceType} onChange={event => setSourceType(event.target.value as RegulatorySourceType)}>{sourceTypes.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
      <label>Issuing authority<input value={issuingAuthority} onChange={event => setIssuingAuthority(event.target.value)} maxLength={250}/></label>
      <label>Authority record<select value={authorityId} onChange={event => setAuthorityId(event.target.value)}><option value="">None selected</option>{authorities.map(authority => <option key={authority.id} value={authority.id}>{authority.name}</option>)}</select></label>
      <label>Version<input value={version} onChange={event => setVersion(event.target.value)} maxLength={100}/></label>
      <label className="wide">Source notes<textarea value={notes} onChange={event => setNotes(event.target.value)} rows={2} placeholder="What a reviewer must confirm before approval"/></label>
    </div>
    <button className="button primary" type="submit" disabled={busy || !title.trim() || !url.trim() || !jurisdiction.trim()}>{busy ? 'Creating…' : 'Create source'}</button>
  </form>
}

function RequirementCreateForm({
  sources,
  onCreated,
  onError,
  onMessage,
}: {
  sources: RegulatorySource[]
  onCreated: (requirement: RegulatoryRequirement) => void
  onError: (message: string) => void
  onMessage: (message: string) => void
}) {
  const [requirementId, setRequirementId] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [jurisdiction, setJurisdiction] = useState('')
  const [facilityTypes, setFacilityTypes] = useState('')
  const [conditions, setConditions] = useState('{}')
  const [sourceId, setSourceId] = useState('')
  const [provisionReference, setProvisionReference] = useState('')
  const [supportingDocuments, setSupportingDocuments] = useState('')
  const [applicationUrl, setApplicationUrl] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!requirementId.trim() || !title.trim() || !jurisdiction.trim()) return
    setBusy(true)
    onError('')
    onMessage('')
    try {
      const requirement = await regulatoryService.createRequirement({
        requirement_id: requirementId.trim(),
        title: title.trim(),
        description: description.trim(),
        jurisdiction: jurisdiction.trim(),
        applicable_facility_types: commaList(facilityTypes),
        applicable_conditions: parseJsonObject(conditions || '{}', 'Applicable conditions'),
        required_supporting_documents: lineList(supportingDocuments),
        ...(sourceId ? { source_id: sourceId } : {}),
        ...(provisionReference.trim() ? { provision_reference: provisionReference.trim() } : {}),
        ...(applicationUrl.trim() ? { official_application_url: applicationUrl.trim() } : {}),
      })
      onCreated(requirement)
      setRequirementId('')
      setTitle('')
      setDescription('')
      setJurisdiction('')
      setFacilityTypes('')
      setConditions('{}')
      setSourceId('')
      setProvisionReference('')
      setSupportingDocuments('')
      setApplicationUrl('')
      onMessage('Requirement created as needs research. Add an approved rule version before it can match any facility.')
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to create the regulatory requirement.'))
    } finally {
      setBusy(false)
    }
  }

  return <form className="reviewer-form" onSubmit={event => void submit(event)}>
    <h3><Plus size={15}/> Add requirement</h3>
    <div className="reviewer-form-grid">
      <label>Requirement ID<input value={requirementId} onChange={event => setRequirementId(event.target.value)} required placeholder="WB_CE_EXAMPLE"/></label>
      <label>Title<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={250}/></label>
      <label>Jurisdiction<input value={jurisdiction} onChange={event => setJurisdiction(event.target.value)} required/></label>
      <label>Official source<select value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="">None selected</option>{sources.map(source => <option key={source.id} value={source.id}>{source.title} · {statusLabel(source.human_review_status)}</option>)}</select></label>
      <label>Applicable facility types<input value={facilityTypes} onChange={event => setFacilityTypes(event.target.value)} placeholder="Clinic, Diagnostic laboratory"/></label>
      <label>Provision reference<input value={provisionReference} onChange={event => setProvisionReference(event.target.value)}/></label>
      <label className="wide">Description<textarea value={description} onChange={event => setDescription(event.target.value)} rows={2}/></label>
      <label className="wide">Applicable conditions (JSON)<textarea value={conditions} onChange={event => setConditions(event.target.value)} rows={2} spellCheck={false}/></label>
      <label className="wide">Required supporting documents (one per line)<textarea value={supportingDocuments} onChange={event => setSupportingDocuments(event.target.value)} rows={3}/></label>
      <label className="wide">Official application URL<input type="url" value={applicationUrl} onChange={event => setApplicationUrl(event.target.value)} placeholder="https://"/></label>
    </div>
    <p className="field-hint">Requirement ID and rule JSON are reviewer-controlled; approval requires an already approved current official source.</p>
    <button className="button primary" type="submit" disabled={busy || !requirementId.trim() || !title.trim() || !jurisdiction.trim()}>{busy ? 'Creating…' : 'Create requirement'}</button>
  </form>
}

function SourceEditForm({
  source,
  authorities,
  onSaved,
  onCancel,
  onError,
  onMessage,
}: {
  source: RegulatorySource
  authorities: RegulatoryAuthority[]
  onSaved: (source: RegulatorySource) => void
  onCancel: () => void
  onError: (message: string) => void
  onMessage: (message: string) => void
}) {
  const [title, setTitle] = useState(source.title)
  const [issuingAuthority, setIssuingAuthority] = useState(source.issuing_authority ?? '')
  const [url, setUrl] = useState(source.official_source_url ?? '')
  const [jurisdiction, setJurisdiction] = useState(source.jurisdiction ?? '')
  const [sourceType, setSourceType] = useState<RegulatorySourceType>(source.source_type)
  const [authorityId, setAuthorityId] = useState(source.authority_id ?? '')
  const [version, setVersion] = useState(source.version ?? '')
  const [notes, setNotes] = useState(source.source_notes ?? '')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !url.trim() || !jurisdiction.trim()) return
    setBusy(true)
    onError('')
    onMessage('')
    try {
      const updated = await regulatoryService.updateSource(source.id, {
        title: title.trim(),
        official_source_url: url.trim(),
        jurisdiction: jurisdiction.trim(),
        source_type: sourceType,
        issuing_authority: issuingAuthority.trim() || null,
        authority_id: authorityId || null,
        version: version.trim() || null,
        source_notes: notes.trim() || null,
      })
      onSaved(updated)
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to update the regulatory source.'))
    } finally {
      setBusy(false)
    }
  }

  return <form className="reviewer-form reviewer-inline-form" onSubmit={event => void submit(event)}>
    <h3>Edit source details</h3>
    <div className="reviewer-form-grid">
      <label>Title<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={300}/></label>
      <label>Official URL<input type="url" value={url} onChange={event => setUrl(event.target.value)} required placeholder="https://"/></label>
      <label>Jurisdiction<input value={jurisdiction} onChange={event => setJurisdiction(event.target.value)} required/></label>
      <label>Source type<select value={sourceType} onChange={event => setSourceType(event.target.value as RegulatorySourceType)}>{sourceTypes.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
      <label>Issuing authority<input value={issuingAuthority} onChange={event => setIssuingAuthority(event.target.value)} maxLength={250}/></label>
      <label>Authority record<select value={authorityId} onChange={event => setAuthorityId(event.target.value)}><option value="">None selected</option>{authorities.map(authority => <option key={authority.id} value={authority.id}>{authority.name}</option>)}</select></label>
      <label>Version<input value={version} onChange={event => setVersion(event.target.value)} maxLength={100}/></label>
      <label className="wide">Source notes<textarea value={notes} onChange={event => setNotes(event.target.value)} rows={2}/></label>
    </div>
    <p className="field-hint">Saving content changes resets this source to unverified and pending review. Re-approve it before approving requirements again.</p>
    <div className="reviewer-actions">
      <button className="button primary small" type="submit" disabled={busy || !title.trim() || !url.trim() || !jurisdiction.trim()}>{busy ? 'Saving…' : 'Save source details'}</button>
      <button className="button secondary small" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
    </div>
  </form>
}

function RequirementEditForm({
  requirement,
  sources,
  onSaved,
  onCancel,
  onError,
  onMessage,
}: {
  requirement: RegulatoryRequirement
  sources: RegulatorySource[]
  onSaved: (requirement: RegulatoryRequirement) => void
  onCancel: () => void
  onError: (message: string) => void
  onMessage: (message: string) => void
}) {
  const [title, setTitle] = useState(requirement.title)
  const [description, setDescription] = useState(requirement.description)
  const [jurisdiction, setJurisdiction] = useState(requirement.jurisdiction)
  const [facilityTypes, setFacilityTypes] = useState(requirement.applicable_facility_types.join(', '))
  const [conditions, setConditions] = useState(JSON.stringify(requirement.applicable_conditions, null, 2))
  const [sourceId, setSourceId] = useState(requirement.source_id ?? '')
  const [provisionReference, setProvisionReference] = useState(requirement.provision_reference ?? '')
  const [supportingDocuments, setSupportingDocuments] = useState(requirement.required_supporting_documents.join('\n'))
  const [applicationUrl, setApplicationUrl] = useState(requirement.official_application_url ?? '')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim() || !jurisdiction.trim()) return
    setBusy(true)
    onError('')
    onMessage('')
    try {
      const updated = await regulatoryService.updateRequirement(requirement.requirement_id, {
        title: title.trim(),
        description: description.trim(),
        jurisdiction: jurisdiction.trim(),
        applicable_facility_types: commaList(facilityTypes),
        applicable_conditions: parseJsonObject(conditions || '{}', 'Applicable conditions'),
        source_id: sourceId || null,
        provision_reference: provisionReference.trim() || null,
        required_supporting_documents: lineList(supportingDocuments),
        official_application_url: applicationUrl.trim() || null,
      })
      onSaved(updated)
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to update the regulatory requirement.'))
    } finally {
      setBusy(false)
    }
  }

  return <form className="reviewer-form reviewer-inline-form" onSubmit={event => void submit(event)}>
    <h3>Edit requirement · {requirement.requirement_id}</h3>
    <div className="reviewer-form-grid">
      <label>Title<input value={title} onChange={event => setTitle(event.target.value)} required maxLength={250}/></label>
      <label>Jurisdiction<input value={jurisdiction} onChange={event => setJurisdiction(event.target.value)} required/></label>
      <label>Official source<select value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="">None selected</option>{sources.map(source => <option key={source.id} value={source.id}>{source.title} · {statusLabel(source.human_review_status)}</option>)}</select></label>
      <label>Provision reference<input value={provisionReference} onChange={event => setProvisionReference(event.target.value)}/></label>
      <label className="wide">Description<textarea value={description} onChange={event => setDescription(event.target.value)} rows={2}/></label>
      <label className="wide">Applicable facility types<input value={facilityTypes} onChange={event => setFacilityTypes(event.target.value)} placeholder="Clinic, Diagnostic laboratory"/></label>
      <label className="wide">Applicable conditions (JSON)<textarea value={conditions} onChange={event => setConditions(event.target.value)} rows={3} spellCheck={false}/></label>
      <label className="wide">Required supporting documents (one per line)<textarea value={supportingDocuments} onChange={event => setSupportingDocuments(event.target.value)} rows={3}/></label>
      <label className="wide">Official application URL<input type="url" value={applicationUrl} onChange={event => setApplicationUrl(event.target.value)} placeholder="https://"/></label>
    </div>
    <p className="field-hint">Saving content changes to an approved requirement resets it to pending review.</p>
    <div className="reviewer-actions">
      <button className="button primary small" type="submit" disabled={busy || !title.trim() || !jurisdiction.trim()}>{busy ? 'Saving…' : 'Save requirement details'}</button>
      <button className="button secondary small" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
    </div>
  </form>
}

function RuleVersionsPanel({
  requirement,
  sources,
  isReviewer,
  onError,
  onMessage,
}: {
  requirement: RegulatoryRequirement
  sources: RegulatorySource[]
  isReviewer: boolean
  onError: (message: string) => void
  onMessage: (message: string) => void
}) {
  const [versions, setVersions] = useState<RegulatoryRuleVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [versionNumber, setVersionNumber] = useState(1)
  const [ruleDefinition, setRuleDefinition] = useState('{\n  "facility_types": ["Clinic"],\n  "conditions": {}\n}')
  const [sourceId, setSourceId] = useState(requirement.source_id ?? '')
  const [effectiveFrom, setEffectiveFrom] = useState('')
  const [effectiveUntil, setEffectiveUntil] = useState('')

  const fetchVersions = useCallback(
    () => regulatoryService.listRuleVersions(requirement.requirement_id),
    [requirement.requirement_id],
  )

  useEffect(() => {
    let active = true
    void fetchVersions()
      .then(rows => {
        if (!active) return
        setVersions(rows)
        setVersionNumber(rows.reduce((highest, row) => Math.max(highest, row.version), 0) + 1)
      })
      .catch(caught => { if (active) onError(errorMessage(caught, 'Unable to load rule versions.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchVersions, onError])

  const createVersion = async (event: FormEvent) => {
    event.preventDefault()
    setBusy('create')
    onError('')
    onMessage('')
    try {
      const created = await regulatoryService.createRuleVersion(requirement.requirement_id, {
        version: versionNumber,
        rule_definition: parseJsonObject(ruleDefinition, 'Rule definition'),
        ...(sourceId ? { source_id: sourceId } : {}),
        ...(effectiveFrom ? { effective_from: effectiveFrom } : {}),
        ...(effectiveUntil ? { effective_until: effectiveUntil } : {}),
      })
      setVersions(current => [created, ...current])
      setVersionNumber(current => current + 1)
      onMessage(`Rule version ${created.version} created as needs research. Approve the requirement and source before approving the rule.`)
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to create the rule version.'))
    } finally {
      setBusy('')
    }
  }

  const reviewVersion = async (version: RegulatoryRuleVersion, status: 'approved' | 'needs_research') => {
    setBusy(version.id)
    onError('')
    onMessage('')
    try {
      const updated = await regulatoryService.reviewRuleVersion(requirement.requirement_id, version.id, status)
      setVersions(current => current.map(item => item.id === updated.id ? updated : item))
      onMessage(status === 'approved' ? `Rule version ${updated.version} approved for human-reviewed evaluation.` : `Rule version ${updated.version} returned to research.`)
    } catch (caught) {
      onError(errorMessage(caught, 'Unable to review the rule version.'))
    } finally {
      setBusy('')
    }
  }

  return <div className="reviewer-versions">
    <div className="panel-head"><div><h3>Rule versions · {requirement.requirement_id}</h3><p>Rule conditions are evaluated deterministically for matching facilities. Only approved current versions are used.</p></div></div>
    {loading ? <LoadingIndicator label="Loading rule versions…" inline/> : versions.length ? <ul className="reviewer-list">{versions.map(version => <li key={version.id}>
      <div className="reviewer-row-head">
        <strong>Version {version.version}</strong>
        <span className={`status-pill ${statusClass(version.human_review_status)}`}>{statusLabel(version.human_review_status)}</span>
      </div>
      <small>Source: {sources.find(source => source.id === version.source_id)?.title ?? requirement.source_id ?? 'Requirement default'} · Effective {version.effective_from ?? 'immediately'}{version.effective_until ? ` to ${version.effective_until}` : ''}</small>
      <pre className="rule-definition">{JSON.stringify(version.rule_definition, null, 2)}</pre>
      {isReviewer && <div className="reviewer-actions">
        {version.human_review_status !== 'approved' && <button className="button secondary small" onClick={() => void reviewVersion(version, 'approved')} disabled={Boolean(busy)}><CheckCircle2 size={14}/>{busy === version.id ? 'Saving…' : 'Approve rule'}</button>}
        {version.human_review_status !== 'needs_research' && <button className="button secondary small" onClick={() => void reviewVersion(version, 'needs_research')} disabled={Boolean(busy)}><RotateCcw size={14}/>Return to research</button>}
      </div>}
    </li>)}</ul> : <p className="empty-state">No rule versions yet.</p>}
    {isReviewer && <form className="reviewer-form" onSubmit={event => void createVersion(event)}>
      <h3><Plus size={15}/> Add rule version</h3>
      <div className="reviewer-form-grid">
        <label>Version number<input type="number" min={1} value={versionNumber} onChange={event => setVersionNumber(Math.max(1, Number(event.target.value) || 1))}/></label>
        <label>Official source<select value={sourceId} onChange={event => setSourceId(event.target.value)}><option value="">Requirement default</option>{sources.map(source => <option key={source.id} value={source.id}>{source.title} · {statusLabel(source.human_review_status)}</option>)}</select></label>
        <label>Effective from<input type="date" value={effectiveFrom} onChange={event => setEffectiveFrom(event.target.value)}/></label>
        <label>Effective until<input type="date" value={effectiveUntil} onChange={event => setEffectiveUntil(event.target.value)}/></label>
        <label className="wide">Rule definition (JSON)<textarea value={ruleDefinition} onChange={event => setRuleDefinition(event.target.value)} rows={5} spellCheck={false}/></label>
      </div>
      <button className="button primary" type="submit" disabled={busy === 'create'}>{busy === 'create' ? 'Creating…' : 'Create rule version'}</button>
    </form>}
  </div>
}

export function ReviewerPage() {
  const { session } = useAuth()
  const [access, setAccess] = useState<ReviewerAccess | null>(null)
  const [accessLoading, setAccessLoading] = useState(true)
  const [sources, setSources] = useState<RegulatorySource[]>([])
  const [authorities, setAuthorities] = useState<RegulatoryAuthority[]>([])
  const [requirements, setRequirements] = useState<RegulatoryRequirement[]>([])
  const [auditLogs, setAuditLogs] = useState<RegulatoryAuditLog[]>([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditLoaded, setAuditLoaded] = useState(false)
  const [selectedRequirementId, setSelectedRequirementId] = useState('')
  const [editingSourceId, setEditingSourceId] = useState('')
  const [editingRequirementId, setEditingRequirementId] = useState('')
  const [tab, setTab] = useState<Tab>('sources')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fetchCatalog = useCallback(
    () => Promise.all([
      regulatoryService.listSources(),
      regulatoryService.listRequirements(),
      regulatoryService.listAuthorities(),
    ]),
    [],
  )

  useEffect(() => {
    let active = true
    void fetchCatalog()
      .then(([sourceRows, requirementRows, authorityRows]) => {
        if (!active) return
        setSources(sourceRows)
        setRequirements(requirementRows)
        setAuthorities(authorityRows)
      })
      .catch(caught => { if (active) setError(errorMessage(caught, 'Unable to load the regulatory catalog.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchCatalog])

  useEffect(() => {
    let active = true
    if (!session?.user.id) return
    void regulatoryService.getOwnReviewerAccess(session.user.id)
      .then(record => { if (active) setAccess(record) })
      .catch(caught => { if (active) setError(errorMessage(caught, 'Unable to verify regulatory reviewer access.')) })
      .finally(() => { if (active) setAccessLoading(false) })
    return () => { active = false }
  }, [session?.user.id])

  const accessPending = Boolean(session?.user.id) && accessLoading
  const isReviewer = access?.is_active === true && ['admin', 'reviewer'].includes(access.role)
  const selectedRequirement = requirements.find(item => item.requirement_id === selectedRequirementId) ?? null

  const auditNeedsLoad = tab === 'audit' && isReviewer && !auditLoaded

  useEffect(() => {
    if (!auditNeedsLoad) return
    let active = true
    void regulatoryService.listAuditLogs()
      .then(rows => {
        if (!active) return
        setAuditLogs(rows)
        setAuditLoaded(true)
      })
      .catch(caught => {
        if (!active) return
        setAuditLoaded(true)
        setError(errorMessage(caught, 'Unable to load the regulatory audit history.'))
      })
      .finally(() => { if (active) setAuditLoading(false) })
    return () => { active = false }
  }, [auditNeedsLoad])

  const approveSource = async (source: RegulatorySource) => {
    if (!window.confirm(`Approve "${source.title}" as a current, verified official source?`)) return
    setBusy(source.id)
    setError('')
    setMessage('')
    try {
      const updated = await regulatoryService.updateSource(source.id, {
        source_status: 'current',
        verification_status: 'verified',
        human_review_status: 'approved',
        last_verified_at: new Date().toISOString(),
      })
      setSources(current => current.map(item => item.id === updated.id ? updated : item))
      setMessage('Source approved as current and verified. Requirements still require their own approval.')
    } catch (caught) {
      setError(errorMessage(caught, 'Unable to approve the regulatory source.'))
    } finally {
      setBusy('')
    }
  }

  const resetSource = async (source: RegulatorySource) => {
    setBusy(source.id)
    setError('')
    setMessage('')
    try {
      const updated = await regulatoryService.updateSource(source.id, {
        source_status: 'unknown',
        verification_status: 'unverified',
        human_review_status: 'needs_research',
        last_verified_at: null,
      })
      setSources(current => current.map(item => item.id === updated.id ? updated : item))
      setMessage('Source returned to research and unverified.')
    } catch (caught) {
      setError(errorMessage(caught, 'Unable to update the regulatory source.'))
    } finally {
      setBusy('')
    }
  }

  const approveRequirement = async (requirement: RegulatoryRequirement) => {
    if (!window.confirm(`Approve requirement "${requirement.title}"? Its current official source must already be approved.`)) return
    setBusy(requirement.requirement_id)
    setError('')
    setMessage('')
    try {
      const updated = await regulatoryService.updateRequirement(requirement.requirement_id, {
        human_review_status: 'approved',
        source_status: 'current',
      })
      setRequirements(current => current.map(item => item.requirement_id === updated.requirement_id ? updated : item))
      setMessage('Requirement approved. A matching approved rule version is still required before facilities see it.')
    } catch (caught) {
      setError(errorMessage(caught, 'Unable to approve the regulatory requirement.'))
    } finally {
      setBusy('')
    }
  }

  const resetRequirement = async (requirement: RegulatoryRequirement) => {
    setBusy(requirement.requirement_id)
    setError('')
    setMessage('')
    try {
      const updated = await regulatoryService.updateRequirement(requirement.requirement_id, {
        human_review_status: 'needs_research',
      })
      setRequirements(current => current.map(item => item.requirement_id === updated.requirement_id ? updated : item))
      setMessage('Requirement returned to research. Existing rule versions remain visible for review.')
    } catch (caught) {
      setError(errorMessage(caught, 'Unable to update the regulatory requirement.'))
    } finally {
      setBusy('')
    }
  }

  return <div className="page reviewer-page">
    <div className="page-header"><div><h1>Reviewer Console</h1><p>Review official sources, requirements, and rule versions before they can match facilities.</p></div><div className="page-actions"><ThemeControl compact /></div></div>
    <div className="demo-banner"><span className="status-pill neutral">REVIEWER WORKFLOW</span><p>Approval records reviewer identity and timestamps for authorised accounts. NIYAM does not determine legal applicability; only explicitly approved current records are evaluated.</p></div>
    {error && <p className="auth-feedback error" role="alert">{error}</p>}
    {message && <p className="auth-feedback success" role="status">{message}</p>}
    {accessPending ? <LoadingIndicator label="Checking reviewer access…" inline/> : !isReviewer ? <p className="auth-feedback error" role="status">Regulatory reviewer access is required to change catalog records. Ask an administrator to add your account to <code>regulatory_reviewers</code>.</p> : null}
    <div className="reviewer-tabs" role="tablist" aria-label="Regulatory reviewer sections">
      <button role="tab" aria-selected={tab === 'sources'} className={tab === 'sources' ? 'active' : ''} onClick={() => setTab('sources')}>Official sources ({sources.length})</button>
      <button role="tab" aria-selected={tab === 'requirements'} className={tab === 'requirements' ? 'active' : ''} onClick={() => setTab('requirements')}>Requirements & rules ({requirements.length})</button>
      <button role="tab" aria-selected={tab === 'audit'} className={tab === 'audit' ? 'active' : ''} onClick={() => { setTab('audit'); setError(''); if (isReviewer && !auditLoaded) { setAuditLoading(true); setAuditLogs([]) } }}>Audit history</button>
    </div>
    {loading ? <LoadingIndicator label="Loading regulatory catalog…" inline/> : tab === 'sources' ? <section className="panel findings-panel">
      <div className="panel-head"><div><h2>Official sources</h2><p>Only current, verified, human-approved sources can support an approved requirement or rule version.</p></div></div>
      {isReviewer && <SourceCreateForm authorities={authorities} onCreated={source => setSources(current => [source, ...current])} onError={setError} onMessage={setMessage}/>}
      {sources.length ? <ul className="reviewer-list">{sources.map(source => <li key={source.id}>
        <div className="reviewer-row-head">
          <strong>{source.title}</strong>
          <div className="reviewer-pills">
            <span className={`status-pill ${statusClass(source.source_status)}`}>{statusLabel(source.source_status)}</span>
            <span className={`status-pill ${statusClass(source.verification_status)}`}>{statusLabel(source.verification_status)}</span>
            <span className={`status-pill ${statusClass(source.human_review_status)}`}>{statusLabel(source.human_review_status)}</span>
          </div>
        </div>
        <small>{[source.jurisdiction, source.issuing_authority, source.source_type, source.version].filter(Boolean).join(' · ')}</small>
        {source.official_source_url && <a href={source.official_source_url} target="_blank" rel="noreferrer">{source.official_source_url}</a>}
        {source.source_notes && <p className="field-hint">{source.source_notes}</p>}
        <small>Last verified: {source.last_verified_at ? new Date(source.last_verified_at).toLocaleString() : 'Not verified'}</small>
        {isReviewer && editingSourceId === source.id && <SourceEditForm
          source={source}
          authorities={authorities}
          onSaved={updated => {
            setSources(current => current.map(item => item.id === updated.id ? updated : item))
            setEditingSourceId('')
            setMessage('Source details updated. Verification was reset to pending review.')
          }}
          onCancel={() => setEditingSourceId('')}
          onError={setError}
          onMessage={setMessage}
        />}
        {isReviewer && editingSourceId !== source.id && <div className="reviewer-actions">
          <button className="button secondary small" onClick={() => { setEditingSourceId(source.id); setError(''); setMessage('') }} disabled={Boolean(busy)}>Edit details</button>
          <button className="button secondary small" onClick={() => void approveSource(source)} disabled={Boolean(busy)}><CheckCircle2 size={14}/>{busy === source.id ? 'Saving…' : 'Approve current source'}</button>
          <button className="button secondary small" onClick={() => void resetSource(source)} disabled={Boolean(busy)}><RotateCcw size={14}/>Return to research</button>
        </div>}
      </li>)}</ul> : <p className="empty-state">No regulatory sources recorded yet.</p>}
    </section> : tab === 'requirements' ? <section className="panel findings-panel">
      <div className="panel-head"><div><h2>Requirements & rule versions</h2><p>Requirements and rule versions start unapproved and only affect facilities after explicit reviewer approval.</p></div></div>
      {isReviewer && <RequirementCreateForm sources={sources} onCreated={requirement => setRequirements(current => [requirement, ...current])} onError={setError} onMessage={setMessage}/>}
      {requirements.length ? <ul className="reviewer-list">{requirements.map(requirement => <li key={requirement.requirement_id} className={selectedRequirementId === requirement.requirement_id ? 'selected' : ''}>
        <div className="reviewer-row-head">
          <div><strong>{requirement.title}</strong><small>{requirement.requirement_id} · {requirement.jurisdiction}</small></div>
          <div className="reviewer-pills">
            <span className={`status-pill ${statusClass(requirement.source_status)}`}>{statusLabel(requirement.source_status)}</span>
            <span className={`status-pill ${statusClass(requirement.human_review_status)}`}>{statusLabel(requirement.human_review_status)}</span>
          </div>
        </div>
        {requirement.description && <p>{requirement.description}</p>}
        <small>Source: {sources.find(source => source.id === requirement.source_id)?.title ?? 'None selected'} · Supporting documents: {requirement.required_supporting_documents.length}</small>
        {isReviewer && editingRequirementId === requirement.requirement_id && <RequirementEditForm
          requirement={requirement}
          sources={sources}
          onSaved={updated => {
            setRequirements(current => current.map(item => item.requirement_id === updated.requirement_id ? updated : item))
            setEditingRequirementId('')
            setMessage('Requirement details saved. Review any reset approval state before re-approving.')
          }}
          onCancel={() => setEditingRequirementId('')}
          onError={setError}
          onMessage={setMessage}
        />}
        {isReviewer && editingRequirementId !== requirement.requirement_id && <div className="reviewer-actions">
          <button className="button secondary small" onClick={() => { setSelectedRequirementId(requirement.requirement_id); setError(''); setMessage('') }}><FileCheck2 size={14}/>Manage rules</button>
          <button className="button secondary small" onClick={() => { setEditingRequirementId(requirement.requirement_id); setError(''); setMessage('') }}>Edit details</button>
          <button className="button secondary small" onClick={() => void approveRequirement(requirement)} disabled={Boolean(busy)}><CheckCircle2 size={14}/>{busy === requirement.requirement_id ? 'Saving…' : 'Approve requirement'}</button>
          <button className="button secondary small" onClick={() => void resetRequirement(requirement)} disabled={Boolean(busy)}><RotateCcw size={14}/>Return to research</button>
        </div>}
        {selectedRequirementId === requirement.requirement_id && <RuleVersionsPanel
          key={requirement.requirement_id}
          requirement={requirement}
          sources={sources}
          isReviewer={isReviewer}
          onError={setError}
          onMessage={setMessage}
        />}
      </li>)}</ul> : <p className="empty-state">No regulatory requirements recorded yet.</p>}
      {selectedRequirement && !requirements.some(item => item.requirement_id === selectedRequirement.requirement_id) && <p className="empty-state">Selected requirement is no longer in the catalog.</p>}
    </section> : <section className="panel findings-panel">
      <div className="panel-head">
        <div><h2>Audit history</h2><p>Latest 50 recorded changes to regulatory sources, requirements, and rule versions.</p></div>
        {isReviewer && <button className="button secondary small" onClick={() => { setAuditLoaded(false); setAuditLoading(true); setAuditLogs([]) }} disabled={auditLoading || auditNeedsLoad}>{auditLoading || auditNeedsLoad ? 'Loading…' : 'Refresh'}</button>}
      </div>
      {!isReviewer ? <p className="empty-state">Regulatory reviewer access is required to read the audit history.</p> : auditLoading || auditNeedsLoad ? <LoadingIndicator label="Loading audit history…" inline/> : auditLogs.length ? <ul className="reviewer-list">{auditLogs.map(log => <li key={log.id}>
        <div className="reviewer-row-head">
          <div><strong>{log.entity_name} · {log.action}</strong><small>{log.entity_id} · {new Date(log.created_at).toLocaleString()}</small></div>
          <span className={`status-pill ${log.action === 'DELETE' ? 'danger' : log.action === 'INSERT' ? 'success' : 'warning'}`}>{log.action}</span>
        </div>
        <small>Actor: {log.actor_id ?? 'System / unknown'}</small>
        {(log.before_data || log.after_data) && <details className="audit-details">
          <summary>View recorded change data</summary>
          <pre className="rule-definition">{JSON.stringify({ before: log.before_data, after: log.after_data }, null, 2)}</pre>
        </details>}
      </li>)}</ul> : <p className="empty-state">No audit records are available yet.</p>}
    </section>}
  </div>
}
