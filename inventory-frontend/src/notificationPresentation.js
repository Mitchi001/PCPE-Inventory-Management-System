export const notificationDate = value => {
  if (!value) return null;
  const source = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value.trim()) ? `${value.trim().replace(' ', 'T')}Z` : value;
  const date = new Date(source);
  return Number.isNaN(date.getTime()) ? null : date;
};

export function notificationTime(value, now = Date.now()) {
  const date = notificationDate(value);
  if (!date) return { label: 'Date not recorded', full: 'Date not recorded' };
  const minutes = Math.floor(Math.max(0, now - date.getTime()) / 60000);
  const full = new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date) + ' PHT';
  const label = minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes} minute${minutes === 1 ? '' : 's'} ago`
    : minutes < 1440 ? `${Math.floor(minutes / 60)} hour${minutes < 120 ? '' : 's'} ago`
      : minutes < 10080 ? `${Math.floor(minutes / 1440)} day${minutes < 2880 ? '' : 's'} ago`
        : new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric' }).format(date);
  return { label, full, dateTime: date.toISOString() };
}
