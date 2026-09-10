import { flushSync } from 'react-dom';
import { cloneElement, isValidElement, useEffect, useState } from 'react';
import TablePagination from './TablePagination.jsx';
import { flattenTableChildren, isDataRow, pageRange } from './paginationRows.js';

export default function PaginatedTable({ children, loading = false, hidePaginationWhenEmpty = false, ...props }) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);
  const sections = flattenTableChildren(children);
  const rows = sections.flatMap(section => isValidElement(section) && section.type === 'tbody' ? flattenTableChildren(section.props.children) : []);
  const dataRows = rows.filter(isDataRow);
  const identity = JSON.stringify(dataRows.map(row => row.key));
  const [paging, setPaging] = useState({ identity, page: 1, size: 10 });
  if (paging.identity !== identity) setPaging({ ...paging, identity, page: 1 });
  const { current, pages, start, end } = pageRange(dataRows.length, paging.identity === identity ? paging.page : 1, paging.size);
  let index = 0;
  const content = sections.map(section => {
    if (!isValidElement(section) || section.type !== 'tbody') return section;
    return cloneElement(section, {}, flattenTableChildren(section.props.children).map(row => {
      if (!isDataRow(row)) return row;
      const rowIndex = index++;
      return printing || (rowIndex >= start && rowIndex < end) ? row : null;
    }));
  });
  return <>
    <table {...props}>{content}</table>
    {(!hidePaginationWhenEmpty || dataRows.length > 0) && <TablePagination loading={loading} total={dataRows.length} page={current} pages={pages} start={start} end={end} pageSize={paging.size}
      onPageChange={page => setPaging({ ...paging, identity, page })}
      onPageSizeChange={size => setPaging({ identity, page: 1, size })} />}
  </>;
}
