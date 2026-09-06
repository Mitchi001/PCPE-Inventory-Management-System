import PaginatedTable from './PaginatedTable';
import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const API_URL = LARAVEL_API_URLS.users;

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        setLoading(true);
        const res = await axios.get(API_URL, { withCredentials: true });
        if (res.data?.success) {
          setLogs(Array.isArray(res.data.recent_activity) ? res.data.recent_activity : []);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, [API_URL]);

  return (
    <div className="app-container">
      <div className="page-header-row">
        <h2 className="page-title"><i className="fas fa-clipboard-list"></i> Audit Logs</h2>
      </div>
      <div className="table-wrapper">
        {loading ? (
          <div className="loading-spinner"><i className="fas fa-spinner fa-spin"></i> Loading...</div>
        ) : (
          <PaginatedTable className="custom-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Action</th>
                <th>Date & Time</th>
                <th>Module</th>
              </tr>
            </thead>
            <tbody>
              {logs.length > 0 ? (
                logs.map((item) => (
                  <tr key={item.audit_trail_id}>
                    <td>{item.username || 'Unknown'}</td>
                    <td>{item.action || '-'}</td>
                    <td>{item.timestamp ? new Date(item.timestamp).toLocaleString() : '-'}</td>
                    <td>{item.module || 'System'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                    No audit logs found.
                  </td>
                </tr>
              )}
            </tbody>
          </PaginatedTable>
        )}
      </div>
    </div>
  );
};

export default AuditLogs;
