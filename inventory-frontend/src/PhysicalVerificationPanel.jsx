import { useEffect, useState } from 'react';
import axios from 'axios';
import { invalidateApiCache, LARAVEL_API_URLS } from './api';
import PaginatedTable from './PaginatedTable';

const labels = { pending: 'Pending verification', found: 'Verified Found', not_found: 'Verified Not Found', recheck: 'Needs Recheck' };

export default function PhysicalVerificationPanel({ sessions, defaultSessionId, isActive, onChanged }) {
  const [selectedSession, setSelectedSession] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState({ records: [], conditions: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const completed = Number(data.session?.status_id) === 14;
  const editable = [13, 16].includes(Number(data.session?.status_id));
  const reopenSession = async () => {
    setSaving(true); setError('');
    try {
      await axios.post(LARAVEL_API_URLS.inventorySessions, { action: 'reopen', session_id: sessionId, reason: reopenReason }, { withCredentials: true });
      setReopenReason(''); refreshAfterChange(); setNotice('Count reopened for correction. Complete the count again after corrections.');
    } catch (err) { setError(err.response?.data?.message || 'Unable to reopen count.'); }
    finally { setSaving(false); }
  };
  const sessionId = Number(selectedSession || defaultSessionId || 0);
  const refreshAfterChange = () => {
    invalidateApiCache(LARAVEL_API_URLS.inventorySessions);
    invalidateApiCache(LARAVEL_API_URLS.reports);
    setRefresh(value => value + 1);
    onChanged?.();
  };
  const mainSessions = sessions.filter(session => !session.parent_inventory_session_id);

  useEffect(() => {
    if (!isActive || !sessionId) return undefined;
    const controller = new AbortController();
    setLoading(true); setError(''); setForm(null);
    axios.get(LARAVEL_API_URLS.physicalVerifications, { withCredentials: true, signal: controller.signal, params: { session_id: sessionId } })
      .then(response => { if (!controller.signal.aborted) setData(response.data); })
      .catch(err => { if (!controller.signal.aborted) { setData({ records: [], conditions: [] }); setError(err.response?.data?.message || 'Unable to load physical verification.'); } })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [sessionId, isActive, refresh]);

  const open = row => {
    const previous = row.verification;
    const reopening = ['found', 'not_found'].includes(previous?.result);
    setNotice(''); setError('');
    setForm({ asset_id: row.asset_id, property_number: row.property_number, previous_verification_id: Number(previous?.verification_id || 0),
      result: reopening ? 'recheck' : 'found', reopening, assigned_office: row.office_name || 'Unassigned', location_assignment_type: row.location_assignment_type || 'unclassified', observed_office_id: '', observed_holder_user_id: '', authorization_status: 'unverified', authorization_reference: '', observed_condition_rate_id: '', observed_location: '', accountability_findings: '', remarks: '', committee_confirmed: false });
  };
  const save = async event => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      await axios.post(LARAVEL_API_URLS.physicalVerifications, { ...form, session_id: sessionId, authorization_status: form.result === 'found' ? form.authorization_status : 'unverified', authorization_reference: form.result === 'found' ? form.authorization_reference : '' }, { withCredentials: true });
      setForm(null); setNotice('Physical verification recorded.'); refreshAfterChange();
    } catch (err) { setError(err.response?.data?.message || 'Unable to save verification.'); }
    finally { setSaving(false); }
  };
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const officeLabel = id => {
    const office = (data.offices || []).find(item => Number(item.office_id) === Number(id));
    return office ? `${office.office_name}${office.department_name ? ` ? ${office.department_name}` : ''}` : id ? `Office #${id}` : 'Not established';
  };
  const personLabel = id => {
    const person = (data.custodians || []).find(item => Number(item.user_id) === Number(id));
    return person ? `${person.first_name || ''} ${person.last_name || ''}`.trim() : id ? `User #${id}` : 'Not established / office custody';
  };
  const custodyHistory = item => {
    let custody;
    try { custody = JSON.parse(item.custody_json || 'null'); } catch { custody = null; }
    if (item.result !== 'found') return null;
    return <span style={{ display: 'block' }}>Observed location: {item.observed_location || 'Not recorded'}. {custody && <>Verified office: {officeLabel(custody.observed_office_id)}. Verified person: {personLabel(custody.observed_holder_user_id)}. Recorded office at verification: {officeLabel(custody.expected_office_id)}. Recorded accountable person: {(custody.expected_holder_ids || []).map(personLabel).join(', ') || 'No active issuance'}. {custody.authorization_status === 'documented' && <>Authorization reference checked: {custody.authorization_reference}.</>}</>} Accountability findings: {item.accountability_findings || 'Not recorded'}</span>;
  };

  const rows = data.records.filter(row => (filter === 'all' || (row.verification?.result || 'pending') === filter)
    && `${row.property_number} ${row.description} ${row.office_name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const unresolved = data.records.filter(row => !['found', 'not_found'].includes(row.verification?.result)).length;

  return <section className="panel" aria-label="Committee physical verification">
    <h3>Physical Verification</h3>
    <p>Record the Inventory Committee’s physical findings. A QR scan alone does not verify an asset. Search by property number when a label is unreadable.</p>
    <div className="report-doc-filter-panel">
      <label>Inventory session <select className="filter-select" value={sessionId || ''} disabled={saving} onChange={e => { setForm(null); setData({ records: [], conditions: [] }); setSelectedSession(e.target.value); }}>
        <option value="">Select inventory</option>{mainSessions.map(session => <option key={session.inventory_count_session_id} value={session.inventory_count_session_id}>{session.session_name}</option>)}
      </select></label>
      <input className="filter-select" aria-label="Search assets for verification" placeholder="Property number or description" value={search} onChange={e => setSearch(e.target.value)} />
      <select className="filter-select" aria-label="Verification status" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All results</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <button type="button" className="btn btn-outline" disabled={saving || loading || !sessionId} onClick={() => setRefresh(value => value + 1)}>Refresh</button>
    </div>
    {error && <p role="alert" className="report-error-inline">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {!sessionId ? <p>Select an inventory session to begin.</p> : loading ? <p role="status">Loading verification records...</p> : <>
      <p>{data.records.length} expected assets · {unresolved} awaiting verification or recheck</p>
      {completed && <div className="panel"><strong>Completed count ? read only</strong><p>Reopening preserves previous decisions and report versions. Discrepancy clearance is a separate process.</p><label>Reason for reopening <textarea maxLength={4000} value={reopenReason} onChange={e => setReopenReason(e.target.value)} /></label><button className="btn btn-outline" disabled={saving || !reopenReason.trim()} onClick={reopenSession}>Reopen count for correction</button></div>}
      {!completed && data.session?.reopened_at && <button className="btn btn-blue" disabled={saving || unresolved > 0} onClick={async () => { setSaving(true); try { await axios.post(LARAVEL_API_URLS.inventorySessions, { action: 'close', session_id: sessionId }, { withCredentials: true }); refreshAfterChange(); } catch (err) { setError(err.response?.data?.message || 'Unable to complete count.'); } finally { setSaving(false); } }}>Complete corrected count</button>}
      {data.schema_ready === false && <p role="alert">Physical verification setup is required before recording results.</p>}
      <PaginatedTable className="data-table">
        <thead><tr><th>Property number</th><th>Description</th><th>Recorded office</th><th>Verification</th><th>Recorded at / Clerk ID</th><th>Action</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.asset_id}><td>{row.property_number}</td><td>{row.description}</td><td>{officeLabel(row.office_id)}<small style={{ display: 'block' }}>{{ fixed: 'Single location', mobile: 'Multiple locations' }[row.location_assignment_type] || 'Location use not specified'}</small></td><td>{labels[row.verification?.result || 'pending']}<details><summary>Decision history</summary>{row.history?.map(item => <p key={item.verification_id}>{labels[item.result]} ? {item.recorded_at} ? Clerk #{item.recorded_by_user_id}: {item.remarks}{custodyHistory(item)}</p>)}</details></td><td>{row.verification ? `${row.verification.recorded_at} / ${row.verification.recorded_by_user_id}` : '—'}</td><td><button className="btn btn-outline" disabled={saving || !data.schema_ready || !editable} onClick={() => open(row)}>{['found', 'not_found'].includes(row.verification?.result) ? 'Reopen for recheck' : 'Record verification'}</button></td></tr>)}</tbody>
      </PaginatedTable>
    </>}
    {form && <form onSubmit={save} className="panel" aria-label="Record committee findings">
      <h4>{form.reopening ? 'Reopen for recheck' : 'Record physical verification'}: {form.property_number}</h4>
      <p>Assigned office: {form.assigned_office}. Location use: {{ fixed: 'Single location', mobile: 'Multiple locations' }[form.location_assignment_type] || 'Not specified'}. Record actual custody separately from the room where the asset was found.</p>
      <div style={{ display: 'grid', gap: 12, maxWidth: 720 }}>
        <label>Committee result <select className="filter-select" value={form.result} disabled={saving || form.reopening} onChange={e => update('result', e.target.value)}><option value="found">Found</option><option value="not_found">Not Found</option><option value="recheck">Needs Recheck</option></select></label>
        {form.result === 'found' && <>
          <label>Observed condition <select required className="filter-select" value={form.observed_condition_rate_id} onChange={e => update('observed_condition_rate_id', e.target.value)}><option value="">Select observed condition</option>{data.conditions.map(condition => <option key={condition.condition_rate_id} value={condition.condition_rate_id}>{condition.condition_label}</option>)}</select></label>
          <label>Observed location <input required maxLength={255} className="filter-select" value={form.observed_location} onChange={e => update('observed_location', e.target.value)} /></label>
          {data.custody_ready && <>
            <label>Verified office custody <select className="filter-select" value={form.observed_office_id} onChange={e => update('observed_office_id', e.target.value)}><option value="">Not established</option>{(data.offices || []).map(office => <option key={office.office_id} value={office.office_id}>{office.office_name}{office.department_name ? ` ? ${office.department_name}` : ''}</option>)}</select></label>
            <label>Verified person holding the asset <select className="filter-select" value={form.observed_holder_user_id} onChange={e => update('observed_holder_user_id', e.target.value)}><option value="">Not established / office custody</option>{(data.custodians || []).map(person => <option key={person.user_id} value={person.user_id}>{person.first_name} {person.last_name}</option>)}</select></label>
            <label>Movement authorization <select className="filter-select" value={form.authorization_status} onChange={e => update('authorization_status', e.target.value)}><option value="unverified">No supporting authorization verified</option><option value="documented">Committee checked documented authorization</option></select></label>
            {form.authorization_status === 'documented' && <label>Transfer / borrowing authorization reference <input required maxLength={500} className="filter-select" value={form.authorization_reference} onChange={e => update('authorization_reference', e.target.value)} /><small>This records evidence checked by the committee; it does not approve movement or change accountability.</small></label>}
          </>}
          <label>Accountability findings <textarea required maxLength={2000} className="filter-select" placeholder="Accountable person confirmed, or describe the discrepancy" value={form.accountability_findings} onChange={e => update('accountability_findings', e.target.value)} /></label>
        </>}
        <label>Committee findings / reason <textarea required maxLength={4000} className="filter-select" value={form.remarks} onChange={e => update('remarks', e.target.value)} /></label>
        <label><input type="checkbox" required checked={form.committee_confirmed} onChange={e => update('committee_confirmed', e.target.checked)} /> I am recording the Inventory Committee’s findings or instruction to recheck.</label>
        <div><button className="btn btn-blue" disabled={saving}>{saving ? 'Saving...' : 'Save verification'}</button> <button type="button" className="btn btn-outline" disabled={saving} onClick={() => setForm(null)}>Cancel</button></div>
      </div>
    </form>}
  </section>;
}
