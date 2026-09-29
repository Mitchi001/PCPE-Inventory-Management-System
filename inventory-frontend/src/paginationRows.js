import { Children, Fragment, cloneElement, isValidElement } from 'react';

export function flattenTableChildren(children, parentKey = '') {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement(child)) return [child];
    const key = JSON.stringify([parentKey, child.key]);
    return child.type === Fragment ? flattenTableChildren(child.props.children, key) : [cloneElement(child, { key })];
  });
}

export function sliceTableRows(rows, start, end, printing = false) {
  let index = 0;
  let parentVisible = false;
  return rows.map(row => {
    if (isDataRow(row)) {
      parentVisible = printing || (index >= start && index < end);
      index++;
      return parentVisible ? row : null;
    }
    if (row?.props?.['data-pagination-detail']) return parentVisible ? row : null;
    return row;
  });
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
