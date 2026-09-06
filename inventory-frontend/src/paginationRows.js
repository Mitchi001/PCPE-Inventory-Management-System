import { Children, Fragment, isValidElement } from 'react';

export function flattenTableChildren(children) {
  return Children.toArray(children).flatMap(child => isValidElement(child) && child.type === Fragment ? flattenTableChildren(child.props.children) : [child]);
}

export function isDataRow(row) {
  if (!isValidElement(row) || row.type !== 'tr') return false;
  const cells = flattenTableChildren(row.props.children);
  // Keep empty/loading messages and report totals visible outside the page slice.
  return cells.length > 0 && !cells.some(cell => Number(cell.props?.colSpan || 1) > 1);
}

export function pageRange(total, page, size) {
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.max(1, Math.min(page, pages));
  const start = (current - 1) * size;
  return { current, pages, start, end: Math.min(start + size, total) };
}
