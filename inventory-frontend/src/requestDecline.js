export const getDeclineDetails = (remarks = '') => {
  const line = String(remarks || '').split('\n').filter(value => value.startsWith('[Decline] ')).at(-1);
  if (!line) return null;
  try {
    const details = JSON.parse(line.slice(10));
    return typeof details.reason === 'string' ? details : null;
  } catch {
    return null;
  }
};

export const visibleRequestRemarks = (remarks = '') => String(remarks || '').split('\n').filter(line => !line.startsWith('[Decline] ')).join('\n').trim();
