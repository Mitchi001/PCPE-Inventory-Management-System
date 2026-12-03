import { notificationDate } from './notificationPresentation.js';

export const sortNotifications = (items, seenIds = []) => {
  const seen = new Set(seenIds);
  const timestamp = date => notificationDate(date)?.getTime() || 0;
  return [...items].sort((left, right) =>
    Number(seen.has(left.id)) - Number(seen.has(right.id))
    || Number(right.priority || 0) - Number(left.priority || 0)
    || timestamp(right.date) - timestamp(left.date)
  );
};
