export const sortNotifications = (items, seenIds = []) => {
  const seen = new Set(seenIds);
  const timestamp = date => Date.parse(date) || 0;
  return [...items].sort((left, right) =>
    Number(seen.has(left.id)) - Number(seen.has(right.id))
    || timestamp(right.date) - timestamp(left.date)
  );
};
