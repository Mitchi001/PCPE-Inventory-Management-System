import { useId, useState } from 'react';
import { reportGroupLabel, reportMoney } from './sharedReportPresentation';
import { automaticOfficerSuggestion } from './reportReview';
import './ReportBatchSelection.css';

const inventoryKey = group => {
  const id = group.rows.find(row => row.inventory_count_session_id)?.inventory_count_session_id;
  return id ? String(id) : `source:${group.source_type || 'inventory_count'}:${reportGroupLabel(group)}`;
};
const groupYears = (group, sessions) => [...new Set(group.rows.map(row => row.inventory_year
  || sessions.find(session => String(session.inventory_count_session_id) === String(row.inventory_count_session_id))?.inventory_year).filter(Boolean).map(String))];
const formLabel = type => type === 'ppe' ? 'Appendix 74 — PPE' : type === 'semi' ? 'Annex A.10 — Semi-expendable' : 'Cost missing';
const hasCost = row => row.asset_value != null && String(row.asset_value).trim() !== '' && Number.isFinite(Number(row.asset_value));

export default function AutomaticReportLists({ groups, funds, busy, onReview, sessions = [], initialFormType = 'ppe', initialInventory = '', initialYear = '', completedDisposal = false, custodian = false }) {
  const headingId = useId();
  const [search, setSearch] = useState('');
  const [inventory, setInventory] = useState(String(initialInventory || ''));
  const [form, setForm] = useState(initialFormType || 'all');
  const [fund, setFund] = useState('');
  const [year, setYear] = useState(String(initialYear || ''));
  const inventories = [...new Map(groups.map(group => [inventoryKey(group), reportGroupLabel(group)])).entries()];
  const years = [...new Set(groups.flatMap(group => groupYears(group, sessions)))].sort((a, b) => Number(b) - Number(a));
  const selectedInventoryName = sessions.find(session => String(session.inventory_count_session_id) === inventory)?.session_name || `Inventory #${inventory}`;
  const groupFunds = [...new Set(groups.map(group => group.fund_source || ''))].sort();
  const query = search.trim().toLowerCase();
  const visible = groups.filter(group => (!inventory || inventoryKey(group) === inventory)
    && (!form || form === 'all' || group.form_type === form)
    && (!fund || (fund === '__missing__' ? !group.fund_source : group.fund_source === fund))
    && (!year || groupYears(group, sessions).includes(year))
    && [reportGroupLabel(group), group.fund_source, group.recorded_holder, automaticOfficerSuggestion(group),
      ...group.rows.map(row => `${row.property_number || ''} ${row.article_name || ''} ${row.description || ''}`)].join(' ').toLowerCase().includes(query));
  const filtered = Boolean(query || inventory || fund || year || (form && form !== 'all'));
  const clearFilters = () => { setSearch(''); setInventory(''); setForm('all'); setFund(''); setYear(''); };

  return <section className="report-batch-selection" aria-labelledby={headingId} id="automatic-report-lists" aria-busy={busy}>
    <div className="report-batch-heading"><h3 id={headingId}>Choose source activity and batch</h3>
      <p>{completedDisposal ? 'Preserve a report of assets whose disposal has already been recorded. This records the saved disposal evidence and does not authorize a new disposal.' : 'Use a batch to include every listed asset in a report requesting assessment. The inspector confirms its condition before disposal review.'}</p></div>
    <fieldset className="report-batch-filters" disabled={busy}><legend className="report-batch-sr-only">Filter eligible batches</legend>
      <label>Source activity<select value={inventory} onChange={event => setInventory(event.target.value)}>
        <option value="">All source activities</option>{inventory && !inventories.some(([id]) => id === inventory) && <option value={inventory}>{selectedInventoryName} (no eligible batches)</option>}{inventories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Form<select value={form} onChange={event => setForm(event.target.value)}>
        <option value="all">All forms</option><option value="ppe">Appendix 74 — PPE</option><option value="semi">Annex A.10 — Semi-expendable</option>
      </select></label>
      <label>Fund<select value={fund} onChange={event => setFund(event.target.value)}>
        <option value="">All funds</option>{groupFunds.map(code => {
          const name = funds.find(item => item.fund_code === code)?.fund_name;
          return <option key={code || '__missing__'} value={code || '__missing__'}>{code ? `${code} — ${name || 'Not registered'}` : 'Fund missing'}</option>;
        })}
      </select></label>
      {(years.length > 0 || year) && <label>Inventory year<select value={year} onChange={event => setYear(event.target.value)}>
        <option value="">All years</option>{year && !years.includes(year) && <option value={year}>{year}</option>}{years.map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>}
      <label className="report-batch-search">Search batches<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Activity, holder, property number, or article" /></label>
    </fieldset>
    <div className="report-batch-summary"><p className="report-batch-count" role="status">{busy ? 'Loading eligible batches…' : `${visible.length} ${visible.length === 1 ? 'batch' : 'batches'} available${filtered ? ' with these filters' : ''}`}</p>
      {filtered && <button type="button" className="btn btn-outline report-batch-clear" disabled={busy} onClick={clearFilters}>Clear filters</button>}</div>
    {visible.length > 0 ? <div className="report-batch-table-scroll" tabIndex={0} role="region" aria-label="Eligible report batches">
      <table className="custom-table report-batch-table"><caption className="report-batch-sr-only">Select a complete batch to prepare its report.</caption>
        <thead><tr><th>Source activity</th><th>Fund</th><th>Form</th><th>Recorded holder / suggested officer</th><th className="report-batch-number">Assets</th><th className="report-batch-number">Acquisition cost</th><th>Batch</th><th>Action</th></tr></thead>
        <tbody>{visible.map(group => {
          const suggestion = automaticOfficerSuggestion(group);
          const costRecorded = group.rows.every(hasCost);
          const validForm = ['ppe', 'semi'].includes(group.form_type);
          const validFund = funds.some(item => item.fund_code === group.fund_source);
          const blockers = [!validForm || !costRecorded ? 'Complete the asset acquisition cost.' : '', !validFund ? 'Select a registered fund in the asset records.' : ''].filter(Boolean);
          const total = group.rows.reduce((sum, row) => sum + Number(row.asset_value || 0) * Number(row.quantity || 1), 0);
          return <tr key={group.key}>
            <td><strong>{reportGroupLabel(group)}</strong>{groupYears(group, sessions).length > 0 && <small>{groupYears(group, sessions).join(', ')}</small>}</td>
            <td>{group.fund_source || 'Fund missing'}{validFund && <small>{funds.find(item => item.fund_code === group.fund_source)?.fund_name}</small>}</td>
            <td>{formLabel(group.form_type)}</td>
            <td>{suggestion ? <><strong>{suggestion}</strong><small>Suggested from active issuance; confirm in the report.</small></> : <>{group.recorded_holder || 'Not recorded'}<small>{group.accountable_officer_suggestion?.state === 'conflict' ? 'Confirm one responsible officer in the report.' : 'Enter the accountable officer in the report.'}</small></>}</td>
            <td className="report-batch-number">{group.rows.length}</td>
            <td className="report-batch-number">{costRecorded ? reportMoney(total) : 'Not recorded'}</td>
            <td>{group.part || 1}</td>
            <td className="report-batch-action"><button type="button" className="btn btn-blue" disabled={busy || blockers.length > 0} onClick={() => onReview(group)} aria-label={`Use batch ${group.part || 1} from ${reportGroupLabel(group)}`}>Use batch</button>
              {blockers.length > 0 && <small>{blockers.join(' ')}</small>}</td>
          </tr>;
        })}</tbody>
      </table>
    </div> : !busy && <div className="report-batch-empty" role="status">
      <strong>{groups.length ? 'No batches match these filters.' : 'No new eligible observations are available.'}</strong>
      <p>{groups.length ? 'Clear the filters or search for another source activity, holder, property number, or article.' : completedDisposal ? 'Assets appear after actual disposal is recorded. Open an existing completed report when its assets have already been captured.' : custodian ? 'Eligible return and earlier inspection records appear here. Continue an existing report for assets already included in a draft or active report.' : 'Confirm a committee finding of Found with Poor or Unserviceable condition in an inventory assigned to you. A QR scan is optional. Continue an existing report for assets already included in a draft or active report.'}</p>
    </div>}
    <small className="report-batch-guidance">Batches stay separated by source activity, fund, form, and recorded holder, with up to 200 assets each. Filters change this table only; choosing a batch includes all of its assets.</small>
  </section>;
}
