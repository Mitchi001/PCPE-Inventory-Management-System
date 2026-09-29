import { createPortal, flushSync } from 'react-dom';
import { cloneElement, isValidElement, useEffect, useState } from 'react';
import TablePagination from './TablePagination.jsx';
import { flattenTableChildren, isDataRow, pageRange, sliceTableRows } from './paginationRows.js';

export default function PaginatedTable({ children, loading = false, hidePaginationWhenEmpty = false, paginationTarget, ...props }) {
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
  const content = sections.map((section, sectionIndex) => {
    if (!isValidElement(section) || section.type !== 'tbody') return section;
    const offset = sections.slice(0, sectionIndex).flatMap(previous => isValidElement(previous) && previous.type === 'tbody' ? flattenTableChildren(previous.props.children).filter(isDataRow) : []).length;
    const bodyRows = flattenTableChildren(section.props.children);
    const visibleRows = sliceTableRows(bodyRows, start - offset, end - offset, printing);
    return cloneElement(section, {}, visibleRows);
  });
  const pagination = (!hidePaginationWhenEmpty || dataRows.length > 0) && <TablePagination loading={loading} total={dataRows.length} page={current} pages={pages} start={start} end={end} pageSize={paging.size}
      onPageChange={page => setPaging({ ...paging, identity, page })}
      onPageSizeChange={size => setPaging({ identity, page: 1, size })} />;
  return <>
    <table {...props}>{content}</table>
    {paginationTarget ? createPortal(pagination, paginationTarget) : pagination}
  </>;
}
