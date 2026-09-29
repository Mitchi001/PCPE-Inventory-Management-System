export const recordedNumber = value => value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
export const reportMoney = value => recordedNumber(value) === null ? 'Not recorded' : new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 }).format(Number(value));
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
export const reportEventLabel = action => ({ save: 'Draft saved', submit: 'Submitted', accept: 'Accepted for inspection', inspection_completed: 'Inspection updated', finalize: 'Report finalized', complete: 'Disposal completion recorded', return: 'Returned for correction', close: 'Closed without disposal' })[action] || String(action).replaceAll('_', ' ');
