import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

const DisposalVerification = () => {
  const [records, setRecords] = useState([]);
  const [savingId, setSavingId] = useState(0);

  const fetchRecords = async () => {
    const res = await axios.get(LARAVEL_API_URLS.inventoryCounts, {
      withCredentials: true,
      params: { view: 'disposal' },
    });
    setRecords(Array.isArray(res.data?.records) ? res.data.records : []);
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const submit = async (inventoryCountId, status) => {
    setSavingId(Number(inventoryCountId));
    try {
      await axios.post(LARAVEL_API_URLS.inventoryCounts, {
        action: 'verify_disposal',
        inventory_count_id: Number(inventoryCountId),
        status,
      }, {
        withCredentials: true,
      });
      await fetchRecords();
    } finally {
      setSavingId(0);
    }
  };

  return (
    <div className="app-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-recycle"></i> Disposal Verification</h2>
          <p className="report-subtitle">Inspector identifies whether an asset should be recommended as a disposal candidate.</p>
        </div>
      </div>

      <table className="custom-table">
        <thead>
          <tr>
            <th>Asset</th>
            <th>Reason</th>
            <th>Verification Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {records.length > 0 ? (
            records.map((item) => (
              <tr key={item.inventory_count_id}>
                <td>{item.asset_name || item.qr_code_string || 'Unregistered QR'}</td>
                <td>{item.disposal_reason || item.scan_status_label || 'Condition-based review'}</td>
                <td>{item.disposal_verification_status || 'pending'}</td>
                <td>
                  <div className="action-buttons">
                    <button className="btn-icon btn-edit" title="Candidate" onClick={() => submit(item.inventory_count_id, 'candidate')} disabled={savingId === Number(item.inventory_count_id)}>
                      <i className="fas fa-check"></i>
                    </button>
                    <button className="btn-icon btn-delete" title="Not Candidate" onClick={() => submit(item.inventory_count_id, 'not_candidate')} disabled={savingId === Number(item.inventory_count_id)}>
                      <i className="fas fa-times"></i>
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr><td colSpan="4" style={{ textAlign: 'center', padding: '18px' }}>No disposal candidates pending review.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default DisposalVerification;
