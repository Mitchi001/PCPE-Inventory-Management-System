const money = value => value == null || value === '' ? '' : Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function UnserviceableFormSheet({ formType, stage, fields, setFields, asAt, setAsAt, maxDate, rows, setItemValue }) {
  const semi = formType === 'semi';
  const disposed = stage === 'disposed';
  const headerInput = (key, label, required = false) => <input aria-label={label} required={required} maxLength={key === 'fund_cluster' ? 100 : 255} value={fields[key] || ''} onChange={e => setFields(f => ({ ...f, [key]: e.target.value }))} />;
  const amountInput = (row, key, label) => <input aria-label={`${label}: ${row.property_number || row.article_name}`} type="number" min="0" step="0.01" value={row[key] ?? ''} onChange={e => setItemValue(row.asset_id, key, e.target.value === '' ? null : Number(e.target.value))} />;
  const headers = ['Date Acquired', 'Particulars / Articles', semi ? 'Semi-Expendable Property No.' : 'Property No.', 'Qty', 'Unit Cost', 'Total Cost', ...(!semi ? ['Accumulated Depreciation'] : []), 'Accumulated Impairment Losses', 'Carrying Amount', 'Remarks'];
  return <div className="unserviceable-paper-scroll" tabIndex={0} role="region" aria-label="Editable report form; scroll horizontally to see all columns">
    <article className="unserviceable-paper">
      <div className="paper-form-number">{semi ? 'Annex A.10' : 'Appendix 74'}<br /><span>Draft</span></div>
      <h2>INVENTORY AND INSPECTION REPORT OF UNSERVICEABLE {semi ? 'SEMI-EXPENDABLE ' : ''}PROPERTY</h2>
      <div className="paper-date"><label>As at <input aria-label="As at" required type="date" max={maxDate} value={asAt} onChange={e => setAsAt(e.target.value)} /></label></div>
      <div className="paper-entity"><label>Entity Name: {headerInput('entity', 'Entity name', true)}</label><label>Fund Cluster: <span>{fields.fund_cluster}</span></label></div>
      <div className="paper-accountability"><label>{headerInput('accountable_officer', 'Accountable officer', true)}<span>(Name of Accountable Officer)</span></label><label>{headerInput('designation', 'Designation', true)}<span>(Designation)</span></label><label><span>{fields.station}</span><span>(Station)</span></label></div>
      <table className="paper-grid"><colgroup>{[6, 12, 8, 3, 6, 6, ...(!semi ? [6] : []), 6, 6, 12, 4, 4, 4, 5, 4, 6, 6, 6].map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup><thead>
        <tr><th colSpan={semi ? 9 : 10}>INVENTORY</th><th colSpan={8}>INSPECTION AND DISPOSAL</th></tr>
        <tr>{headers.map(label => <th rowSpan={2} key={label}>{label}</th>)}<th colSpan={5}>DISPOSAL</th><th rowSpan={2}>Appraised Value</th><th colSpan={2}>RECORD OF SALES</th></tr>
        <tr>{['Sale', 'Transfer', 'Destruction', 'Others (Specify)', 'Total', 'OR No.', 'Amount'].map(label => <th key={label}>{label}</th>)}</tr>
        <tr>{Array.from({ length: 18 }, (_, i) => i + 1).filter(n => !semi || n !== 7).map(n => <th key={n}>({n})</th>)}</tr>
      </thead><tbody>
        {rows.map(row => {
          const method = String(row.mode_of_disposal || '').toLowerCase();
          const sale = ['sale', 'auction', 'public auction'].includes(method);
          return <tr key={row.asset_id}><td>{row.date_acquired}</td><td>{row.article_name}<br />{row.description}</td><td>{row.property_number}</td><td>{row.quantity}</td><td>{money(row.asset_value)}</td><td>{money(Number(row.asset_value) * row.quantity)}</td>
            {!semi && <td>{amountInput(row, 'depreciation', 'Accumulated depreciation')}</td>}<td>{amountInput(row, 'impairment', 'Accumulated impairment losses')}</td><td>{money(row.carrying_amount)}</td><td>{[row.inspection_findings, row.remarks].filter(Boolean).join('; ')}</td>
            <td>{disposed && sale ? row.quantity : ''}</td><td>{disposed && method === 'transfer' ? row.quantity : ''}</td><td>{disposed && method === 'destruction' ? row.quantity : ''}</td><td>{disposed && !sale && !['transfer', 'destruction'].includes(method) ? row.other_disposal_details || row.mode_of_disposal : ''}</td><td>{disposed ? row.quantity : ''}</td><td>{amountInput(row, 'appraised_value', 'Appraised value')}</td>
            <td>{disposed ? row.or_number || '' : ''}</td><td>{disposed ? money(row.sale_amount) : ''}</td></tr>;
        })}
        {Array.from({ length: Math.max(0, 5 - rows.length) }, (_, i) => <tr className="paper-blank-row" key={`blank-${i}`}>{Array.from({ length: semi ? 17 : 18 }, (_, j) => <td key={j}>&nbsp;</td>)}</tr>)}
      </tbody></table>
      <div className="paper-certifications">
        <section className="paper-request"><p>I HEREBY request inspection and disposition, pursuant to Section 79 of PD 1445, of the property enumerated above.</p><div className="paper-request-signatures">
          <div><strong>Requested by:</strong><label className="paper-signature">{headerInput('accountable_officer', 'Requested by', true)}<span>Signature over Printed Name of Accountable Officer</span></label><label className="paper-signature">{headerInput('designation', 'Designation of accountable officer', true)}<span>Designation of Accountable Officer</span></label></div>
          <div><strong>Approved by:</strong><label className="paper-signature">{headerInput('approved_by', 'Authorized official')}<span>Signature over Printed Name of Authorized Official</span></label><label className="paper-signature">{headerInput('approver_designation', 'Official designation')}<span>Designation of Authorized Official</span></label></div>
        </div></section>
        <section><p>I CERTIFY that I have inspected each and every article enumerated in this report, and that the disposition made thereof was, in my judgment, the best for the public interest.</p><label className="paper-signature paper-bottom-signature">{headerInput('inspector', 'Inspection officer')}<span>Signature over Printed Name of Inspection Officer</span></label></section>
        <section><p>I CERTIFY that I have witnessed the disposition of the articles enumerated on this report this ____ day of __________, ____.</p><label className="paper-signature paper-bottom-signature">{headerInput('witness', 'Witness')}<span>Signature over Printed Name of Witness</span></label></section>
      </div>
    </article>
  </div>;
}
