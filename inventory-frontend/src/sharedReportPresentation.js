export const recordedNumber = value => value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
export const reportMoney = value => recordedNumber(value) === null ? 'Not recorded' : new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 }).format(Number(value));
export const reportGroupLabel = group => group.source_label || group.inventory_session_name || (group.source_type === 'disposal_case' ? 'Return / maintenance inspection' : 'Inventory activity not recorded');
export function reportListPresentation(report, funds = []) {
  const name = String(report.batch_name || '').trim();
  const fund = String(report.fund_cluster || '').trim();
  const form = String(report.form_type || '').toLowerCase();
  const generated = name.match(/^(.+) \/ ([^/]+) \/ (PPE|SEMI) \/ Batch ([1-9]\d*)$/i);
  const batchTitle = generated && generated[2].trim().toLowerCase() === fund.toLowerCase() && generated[3].toLowerCase() === form
    ? `${generated[1]} — Batch ${generated[4]}` : name;
  const fundName = funds.find(item => String(item.fund_code).toLowerCase() === fund.toLowerCase())?.fund_name
    || ({ GF: 'General Fund', STF: 'Special Trust Fund' })[fund.toUpperCase()];
  const count = recordedNumber(report.asset_count);
  const details = [count !== null && Number.isInteger(count) && count >= 0 ? `${count} ${count === 1 ? 'asset' : 'assets'}` : 'Asset count not recorded',
    fund ? fundName ? `${fundName} (${fund})` : fund : 'Fund not recorded',
    ({ ppe: 'PPE', semi: 'Semi-expendable' })[form] || form || 'Form not recorded'];
  return { batchTitle, details: details.join(' · ') };
}
export function reportDate(value) {
  if (!value) return 'Not recorded';
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return String(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).toLocaleDateString('en-PH', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const hasRecordedDisposal = row => Boolean(row.date_disposed && row.mode_of_disposal);
export function summarizeSharedReport(rows = []) {
  const costs = rows.map(row => {
    const cost = recordedNumber(row.asset_value);
    const quantity = row.quantity == null ? 1 : recordedNumber(row.quantity);
    return cost !== null && quantity !== null ? cost * quantity : null;
  });
  const sales = rows.map(row => recordedNumber(row.sale_amount)).filter(value => value !== null);
  return {
    assets: rows.length,
    acquisition: costs.length && costs.every(value => value !== null) ? costs.reduce((sum, value) => sum + value, 0) : null,
    sales: sales.length ? sales.reduce((sum, value) => sum + value, 0) : null,
    salesRecorded: sales.length,
    disposed: rows.filter(hasRecordedDisposal).length,
  };
}
export const reportEventLabel = action => ({ archive_completed: 'Completed disposal recorded', save: 'Draft saved', submit: 'Submitted', review: 'Custodian review saved', accept: 'Accepted for inspection', inspection_completed: 'Inspection updated', separate_outcomes: 'Inspection outcomes separated', finalize: 'Reviewed report locked', complete: 'Completed disposal report created', return: 'Returned for correction', close: 'Closed without disposal' })[action] || String(action).replaceAll('_', ' ');
