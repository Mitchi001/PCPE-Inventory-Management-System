import { useState } from 'react';
import { reportMoney } from './sharedReportPresentation';

export default function AutomaticReportLists({ groups, funds, busy, onReview }) {
  const [search, setSearch] = useState('');
  const visible = groups.filter(group => [group.inventory_session_name, group.fund_source, group.recorded_holder, ...group.rows.map(row => `${row.property_number} ${row.article_name}`)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="automatic-report-lists" aria-label="Automatic unserviceable asset lists" id="automatic-report-lists">
    <h3>Unserviceable asset lists</h3><p>All eligible assets reported Poor / Unserviceable are included automatically. Review a list, confirm its accountable officer, then submit it to the custodian.</p>
    <label>Search lists<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Inventory activity, fund, holder, or property number" /></label>
    {visible.map(group => <article key={group.key} className="automatic-report-list">
      <div><h4>{group.inventory_session_name} · {group.fund_source || 'Fund missing'} · {group.form_type === 'ppe' ? 'Appendix 74 — PPE' : group.form_type === 'semi' ? 'Annex A.10 — Semi-expendable' : 'Cost missing'}</h4><p>{group.rows.length} assets · Acquisition cost {reportMoney(group.rows.reduce((sum, row) => sum + Number(row.asset_value || 0), 0))} · Batch {group.part}</p><p>Recorded holder: {group.recorded_holder || 'Not recorded'}. Confirm the responsible officer during review.</p></div>
      <button type="button" className="btn btn-blue" disabled={busy || !['ppe', 'semi'].includes(group.form_type) || !funds.some(fund => fund.fund_code === group.fund_source)} onClick={() => onReview(group)}>Review report list</button>
      {(!['ppe', 'semi'].includes(group.form_type) || !funds.some(fund => fund.fund_code === group.fund_source)) && <p role="status">Complete the asset cost and registered fund before preparing this report.</p>}
      <details><summary>View included assets</summary><div className="preparation-picker" tabIndex={0} role="region" aria-label="Automatically included assets"><table className="custom-table"><thead><tr><th>Property / Article</th><th>Observed condition</th></tr></thead><tbody>{group.rows.map(row => <tr key={row.asset_id}><td>{row.property_number} · {row.article_name}<br /><small>{row.description}</small></td><td>{Number(row.clerk_condition_id) >= 5 ? 'Reported Unserviceable' : 'Reported Poor / Needs repair'}</td></tr>)}</tbody></table></div></details>
    </article>)}
    {!visible.length && <p>{busy ? 'Loading report lists…' : 'No unreported eligible assets match. Assets in draft or active reports are excluded; continue those reports below.'}</p>}
    <small>Lists are separated by inventory activity, fund, property type, and recorded holder. Larger lists are split into batches of up to 200 assets. Submission requires your review and confirmation.</small>
  </section>;
}
