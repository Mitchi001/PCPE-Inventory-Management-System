import './TablePagination.css';

export default function TablePagination({ total, page, pages, start, end, pageSize, onPageChange, onPageSizeChange, loading = false, label = 'records' }) {
  return <nav className="table-pagination" aria-label={`${label} pagination`}>
    <p aria-live="polite">{loading ? 'Loading...' : `${total ? start + 1 : 0}-${end} of ${total} matching ${label}`}</p>
    <label>Rows per page <select value={pageSize} disabled={loading} onChange={event => onPageSizeChange(Number(event.target.value))}>
      {[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}
    </select></label>
    <div><button type="button" className="btn-reset-light" disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="btn-reset-light" disabled={loading || page >= pages} onClick={() => onPageChange(page + 1)}>Next</button></div>
  </nav>;
}
