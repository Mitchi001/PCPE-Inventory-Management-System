const STATUS_LABELS = {
  temporary: 'Temporary password — awaiting user change',
  user_set: 'Password changed by user',
  unknown: 'Password status unknown',
};

const displayDate = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Singapore', year: 'numeric', month: 'short', day: 'numeric',
  hour: 'numeric', minute: '2-digit',
});

export const accountPasswordStatus = (status) => {
  const state = Object.hasOwn(STATUS_LABELS, status?.state) ? status.state : 'unknown';
  const timestamp = typeof status?.changed_at === 'string' ? status.changed_at.trim() : '';
  // Older API SQL timestamps use the Laravel application's UTC timezone.
  const value = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(timestamp)
    ? timestamp.replace(' ', 'T') + 'Z' : timestamp;
  const date = value ? new Date(value) : null;
  const changedAt = state !== 'unknown' && date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
  return {
    state, label: STATUS_LABELS[state], changedAt,
    changedAtLabel: changedAt ? `${state === 'temporary' ? 'Temporary password issued' : 'Password changed'}: ${displayDate.format(date)} (SGT)` : null,
  };
};
