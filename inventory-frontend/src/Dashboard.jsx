import { useEffect, useState } from 'react';
import { LARAVEL_API_URLS, getCachedApi } from './api';

const DEFAULT_ADMIN_STATS = {
  total_users: 0,
  total_assets: 0,
  critical_assets: 0,
  pending_issuance_approvals: 0,
  assets_under_maintenance: 0,
  ongoing_count_sessions: 0,
  total_scanned_ongoing: 0,
  discrepancies_found: 0,
  high_risk_assets: 0,
  medium_risk_assets: 0,
  low_risk_assets: 0
};

const Dashboard = ({ userType, onNavigate }) => {
  const isAdmin = userType === 'Admin';
  const [stats, setStats] = useState({
    total_assets: 0,
    available_assets: 0,
    issued_assets: 0,
    maintenance_assets: 0,
    recent_activity: [],
    condition_monitor: {
      new: 0,
      good: 0,
      fair: 0,
      poor: 0,
      condemned: 0
    },
    classification_breakdown: [],
    classification_breakdown_by_condition: {
      new: [],
      good: [],
      fair: [],
      poor: [],
      condemned: []
    },
    attention_summary: {
      poor_condition_assets: 0,
      condemned_assets: 0,
      maintenance_assets: 0,
      issued_over_90_days: 0,
      pending_inspections: 0,
      disposal_candidates: 0
    },
    top_accountable_users: [],
    recent_issuance_records: []
  });
  const [adminData, setAdminData] = useState({
    stats: DEFAULT_ADMIN_STATS,
    recent_activity: []
  });
  const [pieTooltip, setPieTooltip] = useState(null);
  const [barTooltip, setBarTooltip] = useState(null);
  const [activeConditionFilter, setActiveConditionFilter] = useState('all');

  const API_URL = LARAVEL_API_URLS.dashboard;
  const ADMIN_API_URL = LARAVEL_API_URLS.users;

  useEffect(() => {
    if (isAdmin) {
      getCachedApi(ADMIN_API_URL, { withCredentials: true })
        .then((res) => {
          if (res.data?.success) {
            setAdminData({
              stats: res.data.stats || DEFAULT_ADMIN_STATS,
              recent_activity: res.data.recent_activity || []
            });
          }
        })
        .catch((err) => console.error(err));
      return;
    }

    getCachedApi(API_URL, { withCredentials: true })
      .then((res) => setStats({ ...res.data, recent_activity: res.data.recent_activity || [] }))
      .catch((err) => console.error(err));
  }, [ADMIN_API_URL, API_URL, isAdmin]);

  if (isAdmin) {
    const s = adminData.stats;
    const adminTotalAssets = Number(s.total_assets || 0);
    const adminTrackPercent = (value, base = adminTotalAssets) => {
      const num = Number(value || 0);
      if (base <= 0) return num > 0 ? 100 : 0;
      return Math.max(0, Math.min(100, Math.round((num / base) * 100)));
    };
    const adminSummaryCards = [
      { key: 'total_users', title: 'Total Users', value: Number(s.total_users || 0), icon: 'fas fa-users', tone: 'navy', percent: adminTrackPercent(Number(s.total_users || 0), Math.max(1, Number(s.total_users || 0))) },
      { key: 'total_assets', title: 'Total Assets (System-wide)', value: Number(s.total_assets || 0), icon: 'fas fa-boxes', tone: 'blue', percent: adminTrackPercent(Number(s.total_assets || 0), Math.max(1, Number(s.total_assets || 0))) },
      { key: 'ongoing', title: 'Ongoing Count Sessions', value: Number(s.ongoing_count_sessions || 0), icon: 'fas fa-clipboard-check', tone: 'green', percent: adminTrackPercent(Number(s.ongoing_count_sessions || 0), 10) },
      { key: 'high_risk', title: 'High Risk Assets', value: Number(s.high_risk_assets || 0), icon: 'fas fa-radiation', tone: 'orange', percent: adminTrackPercent(Number(s.high_risk_assets || 0)) },
      { key: 'pending', title: 'Pending Issuance', value: Number(s.pending_issuance_approvals || 0), icon: 'fas fa-hourglass-half', tone: 'orange', percent: adminTrackPercent(Number(s.pending_issuance_approvals || 0), 10) },
      { key: 'critical', title: 'Critical Condition', value: Number(s.critical_assets || 0), icon: 'fas fa-exclamation-triangle', tone: 'blue', percent: adminTrackPercent(Number(s.critical_assets || 0)) },
      { key: 'maintenance', title: 'Under Maintenance', value: Number(s.assets_under_maintenance || 0), icon: 'fas fa-tools', tone: 'navy', percent: adminTrackPercent(Number(s.assets_under_maintenance || 0)) },
      { key: 'discrepancies', title: 'Discrepancies Found', value: Number(s.discrepancies_found || 0), icon: 'fas fa-search-minus', tone: 'green', percent: adminTrackPercent(Number(s.discrepancies_found || 0), 10) }
    ];
    return (
      <div className="dashboard-container admin-dashboard-like">
        <div className="dashboard-header-main admin-dashboard-header">
          <h1 className="dashboard-title">
            <i className="fas fa-chart-pie"></i> Admin Dashboard
          </h1>
          <div className="admin-quick-actions">
            <button className="btn btn-green" onClick={() => onNavigate?.('admin')}>
              <i className="fas fa-user-plus"></i> Add User
            </button>
            <button className="btn btn-blue" onClick={() => onNavigate?.('reports')}>
              <i className="fas fa-chart-line"></i> View Reports
            </button>
            <button className="btn btn-gray" onClick={() => onNavigate?.('auditlogs')}>
              <i className="fas fa-clipboard-list"></i> View Audit Logs
            </button>
          </div>
        </div>

        <div className="custodian-kpi-grid admin-kpi-grid">
          {adminSummaryCards.map((card) => (
            <div className="custodian-kpi-card" key={card.key}>
              <div className="custodian-kpi-head">
                <div>
                  <p>{card.title}</p>
                  <h3>{card.value}</h3>
                </div>
                <span className={`custodian-kpi-icon ${card.tone}`}>
                  <i className={card.icon}></i>
                </span>
              </div>
              <div className="custodian-kpi-track">
                <span className={`custodian-kpi-fill ${card.tone}`} style={{ width: `${card.percent}%` }}></span>
              </div>
            </div>
          ))}
        </div>

        <div className="split-view admin-dashboard-panels">
          <div className="panel">
            <div className="panel-header-row">
              <h3>Recent System Activity</h3>
              <button className="btn-mini" onClick={() => onNavigate?.('auditlogs')}>View Logs</button>
            </div>
            <table className="simple-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Action</th>
                  <th>Date & Time</th>
                  <th>Module</th>
                </tr>
              </thead>
              <tbody>
                {adminData.recent_activity.length > 0 ? (
                  adminData.recent_activity.map((item) => (
                    <tr key={item.audit_trail_id}>
                      <td>{item.username || 'Unknown'}</td>
                      <td>{item.action || '-'}</td>
                      <td>{item.timestamp ? new Date(item.timestamp).toLocaleString() : '-'}</td>
                      <td>{item.module || 'System'}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#999' }}>No activity records.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <div className="panel-header-row"><h3>Physical Count Monitoring</h3></div>
            <div className="admin-monitor-list">
              <div className="admin-monitor-item"><span>Ongoing Sessions</span><strong>{s.ongoing_count_sessions}</strong></div>
              <div className="admin-monitor-item"><span>Total Scanned This Session</span><strong>{s.total_scanned_ongoing}</strong></div>
              <div className="admin-monitor-item"><span>Discrepancies Found</span><strong>{s.discrepancies_found}</strong></div>
            </div>

            <div className="panel-header-row" style={{ marginTop: '16px' }}><h3>Risk Summary</h3></div>
            <div className="admin-monitor-list">
              <div className="admin-monitor-item"><span>High Risk Assets</span><strong>{s.high_risk_assets}</strong></div>
              <div className="admin-monitor-item"><span>Medium Risk Assets</span><strong>{s.medium_risk_assets}</strong></div>
              <div className="admin-monitor-item"><span>Low Risk Assets</span><strong>{s.low_risk_assets}</strong></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const conditionMonitor = {
    new: Number(stats?.condition_monitor?.new ?? 0),
    good: Number(stats?.condition_monitor?.good ?? 0),
    fair: Number(stats?.condition_monitor?.fair ?? 0),
    poor: Number(stats?.condition_monitor?.poor ?? 0),
    condemned: Number(stats?.condition_monitor?.condemned ?? 0)
  };
  const totalMonitor = Object.values(conditionMonitor).reduce((sum, value) => sum + value, 0);
  const conditionPercentages = {
    new: totalMonitor > 0 ? Math.round((conditionMonitor.new / totalMonitor) * 100) : 0,
    good: totalMonitor > 0 ? Math.round((conditionMonitor.good / totalMonitor) * 100) : 0,
    fair: totalMonitor > 0 ? Math.round((conditionMonitor.fair / totalMonitor) * 100) : 0,
    poor: totalMonitor > 0 ? Math.round((conditionMonitor.poor / totalMonitor) * 100) : 0
  };
  const usedPercent = conditionPercentages.new + conditionPercentages.good + conditionPercentages.fair + conditionPercentages.poor;
  conditionPercentages.condemned = Math.max(0, 100 - usedPercent);

  const conditionSegments = [
    { key: 'new', label: 'New', value: conditionMonitor.new, color: '#10b981', percent: conditionPercentages.new || 0 },
    { key: 'good', label: 'Good', value: conditionMonitor.good, color: '#16a34a', percent: conditionPercentages.good || 0 },
    { key: 'fair', label: 'Fair', value: conditionMonitor.fair, color: '#eab308', percent: conditionPercentages.fair || 0 },
    { key: 'poor', label: 'Poor', value: conditionMonitor.poor, color: '#f97316', percent: conditionPercentages.poor || 0 },
    { key: 'condemned', label: 'Condemned', value: conditionMonitor.condemned, color: '#dc2626', percent: conditionPercentages.condemned || 0 }
  ];

  const classificationData = Array.isArray(stats.classification_breakdown) ? stats.classification_breakdown : [];
  const classificationByConditionRaw = stats?.classification_breakdown_by_condition || {};
  const classificationByCondition = {
    new: Array.isArray(classificationByConditionRaw.new) ? classificationByConditionRaw.new : [],
    good: Array.isArray(classificationByConditionRaw.good) ? classificationByConditionRaw.good : [],
    fair: Array.isArray(classificationByConditionRaw.fair) ? classificationByConditionRaw.fair : [],
    poor: Array.isArray(classificationByConditionRaw.poor) ? classificationByConditionRaw.poor : [],
    condemned: Array.isArray(classificationByConditionRaw.condemned) ? classificationByConditionRaw.condemned : []
  };
  const selectedConditionLabel = conditionSegments.find((segment) => segment.key === activeConditionFilter)?.label || 'All';
  const filteredClassificationData =
    activeConditionFilter === 'all'
      ? classificationData
      : (classificationByCondition[activeConditionFilter] || []);

  const handleConditionFilter = (key) => {
    setActiveConditionFilter((prev) => (prev === key ? 'all' : key));
    setBarTooltip(null);
  };

  const maxClassification = Math.max(...filteredClassificationData.map((item) => Number(item.total || 0)), 0);
  const barStep = Math.max(1, Math.ceil(Math.max(1, maxClassification) / 4));
  const barAxisMax = barStep * 4;
  const barTicks = [0, barStep, barStep * 2, barStep * 3, barStep * 4];
  const BAR_PLOT_HEIGHT = 180;
  const BAR_LABEL_SPACE = 36;
  const recentIssuance = Array.isArray(stats.recent_issuance_records) ? stats.recent_issuance_records : [];
  const topAccountableUsers = Array.isArray(stats.top_accountable_users) ? stats.top_accountable_users : [];
  const attentionSummary = stats.attention_summary || {};
  const poorConditionCount = Number(attentionSummary.poor_condition_assets || conditionMonitor.poor || 0);
  const condemnedCount = Number(attentionSummary.condemned_assets || conditionMonitor.condemned || 0);
  const maintenanceCount = Number(attentionSummary.maintenance_assets || stats.maintenance_assets || 0);
  const oldIssuedCount = Number(attentionSummary.issued_over_90_days || 0);
  const pendingInspectionCount = Number(attentionSummary.pending_inspections || 0);
  const disposalCandidateCount = Number(attentionSummary.disposal_candidates || 0);
  const issuedPercent = Number(stats.total_assets || 0) > 0 ? Math.round((Number(stats.issued_assets || 0) / Number(stats.total_assets || 0)) * 100) : 0;
  const availablePercent = Number(stats.total_assets || 0) > 0 ? Math.round((Number(stats.available_assets || 0) / Number(stats.total_assets || 0)) * 100) : 0;
  const healthyAssets = conditionMonitor.new + conditionMonitor.good;
  const healthPercent = totalMonitor > 0 ? Math.round((healthyAssets / totalMonitor) * 100) : 0;
  const attentionTotal = poorConditionCount + condemnedCount + maintenanceCount + oldIssuedCount + pendingInspectionCount + disposalCandidateCount;
  const formatDate = (value) => value ? new Date(value).toLocaleDateString() : '-';

  const summaryCards = [
    {
      key: 'total',
      title: 'Total Assets',
      value: Number(stats.total_assets || 0),
      icon: 'fas fa-cube',
      tone: 'navy',
      percent: 100,
      caption: `${healthPercent}% in new or good condition`,
      page: 'assets'
    },
    {
      key: 'issued',
      title: 'Issued',
      value: Number(stats.issued_assets || 0),
      icon: 'fas fa-exchange-alt',
      tone: 'blue',
      percent: issuedPercent,
      caption: `${issuedPercent}% currently accountable`,
      page: 'issuance',
      options: { tab: 'issued' }
    },
    {
      key: 'available',
      title: 'Available (In Stock)',
      value: Number(stats.available_assets || 0),
      icon: 'fas fa-check-circle',
      tone: 'green',
      percent: availablePercent,
      caption: `${availablePercent}% ready for issuance`,
      page: 'issuance',
      options: { tab: 'available' }
    }
  ];

  const attentionCards = [
    { key: 'inspections', label: 'Pending Inspections', value: pendingInspectionCount, icon: 'fas fa-user-check', tone: 'blue', page: 'inspections' },
    { key: 'old-issued', label: 'Issued Over 90 Days', value: oldIssuedCount, icon: 'fas fa-calendar-day', tone: 'yellow', page: 'issuance', options: { tab: 'issued' } },
    { key: 'poor', label: 'Poor Condition', value: poorConditionCount, icon: 'fas fa-exclamation-triangle', tone: 'orange', page: 'assets' },
    { key: 'disposal', label: 'Disposal Candidates', value: disposalCandidateCount + condemnedCount, icon: 'fas fa-clipboard-check', tone: 'red', page: 'disposalVerification' }
  ];

  const quickActions = [
    { label: 'Add Asset', icon: 'fas fa-plus', page: 'assets', options: { action: 'add' } },
    { label: 'Issue Asset', icon: 'fas fa-exchange-alt', page: 'issuance', options: { tab: 'available' } },
    { label: 'Verify Tags', icon: 'fas fa-tags', page: 'propertytags' },
    { label: 'Start Inspection', icon: 'fas fa-user-check', page: 'inspections' },
    { label: 'Review Disposal', icon: 'fas fa-clipboard-list', page: 'disposalVerification' },
    { label: 'Reports', icon: 'fas fa-file-alt', page: 'reports' }
  ];

  return (
    <div className="dashboard-container custodian-dashboard">
      <div className="dashboard-header-main custodian-page-header">
        <h1 className="dashboard-title">Dashboard</h1>
        <p className="dashboard-subtitle">Overview of your campus assets and activities</p>
      </div>

      <div className="custodian-hero">
        <div>
          <h2>Property Custodian Dashboard</h2>
          <p>Manage assets, issuance records, and end-user accountability.</p>
        </div>
        <div className="custodian-hero-status">
          <span>{attentionTotal}</span>
          <small>items need attention</small>
        </div>
      </div>

      <div className="custodian-kpi-grid">
        {summaryCards.map((card) => (
          <button
            type="button"
            className="custodian-kpi-card custodian-kpi-button"
            key={card.key}
            onClick={() => onNavigate?.(card.page, card.options || {})}
          >
            <div className="custodian-kpi-head">
              <div>
                <p>{card.title}</p>
                <h3>{card.value}</h3>
                <small>{card.caption}</small>
              </div>
              <span className={`custodian-kpi-icon ${card.tone}`}>
                <i className={card.icon}></i>
              </span>
            </div>
            <div className="custodian-kpi-track">
              <span className={`custodian-kpi-fill ${card.tone}`} style={{ width: `${Math.min(100, Math.max(0, card.percent))}%` }}></span>
            </div>
          </button>
        ))}
      </div>

      <div className="custodian-action-grid">
        <div className="custodian-panel custodian-attention-panel">
          <div className="custodian-section-head">
            <div>
              <h3>Needs Attention</h3>
              <p>Priority checks for daily custodial work</p>
            </div>
            <span className={`custodian-attention-total ${attentionTotal > 0 ? 'has-items' : ''}`}>{attentionTotal}</span>
          </div>
          <div className="custodian-attention-list">
            {attentionCards.map((item) => (
              <button
                type="button"
                className={`custodian-attention-item ${item.tone}`}
                key={item.key}
                onClick={() => onNavigate?.(item.page, item.options || {})}
              >
                <span className="custodian-attention-icon"><i className={item.icon}></i></span>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </button>
            ))}
          </div>
        </div>

        <div className="custodian-panel custodian-quick-panel">
          <div className="custodian-section-head">
            <div>
              <h3>Quick Actions</h3>
              <p>Jump straight into common workflows</p>
            </div>
          </div>
          <div className="custodian-quick-actions">
            {quickActions.map((action) => (
              <button
                type="button"
                className="custodian-quick-action"
                key={action.label}
                onClick={() => onNavigate?.(action.page, action.options || {})}
                title={action.label}
              >
                <i className={action.icon}></i>
                <span>{action.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="custodian-visual-grid">
        <div className="custodian-panel">
          <h3>Equipment Condition Monitor</h3>
          <div className="custodian-condition-wrap">
            <div className="custodian-condition-pie">
              <svg viewBox="0 0 180 180" className="custodian-condition-svg">
                {totalMonitor > 0 ? (
                  (() => {
                    const radius = 56;
                    const circumference = 2 * Math.PI * radius;
                    let cumulativeRatio = 0;
                    return conditionSegments
                      .filter((segment) => segment.value > 0)
                      .map((segment) => {
                        const ratio = segment.value / totalMonitor;
                        const dash = Math.max(ratio * circumference - 3, 0);
                        const offset = -cumulativeRatio * circumference;
                        cumulativeRatio += ratio;
                        return (
                          <circle
                            key={segment.key}
                            cx="90"
                            cy="90"
                            r={radius}
                            fill="transparent"
                            stroke={segment.color}
                            strokeWidth="30"
                            strokeDasharray={`${dash} ${circumference}`}
                            strokeDashoffset={offset}
                            transform="rotate(-90 90 90)"
                            strokeLinecap="butt"
                            className="custodian-pie-segment"
                            onClick={() => handleConditionFilter(segment.key)}
                            onMouseMove={(e) => {
                              const rect = e.currentTarget.ownerSVGElement.getBoundingClientRect();
                              setPieTooltip({
                                x: e.clientX - rect.left + 10,
                                y: e.clientY - rect.top - 10,
                                text: `${segment.label}: ${segment.value} (${segment.percent}%)`
                              });
                            }}
                            onMouseLeave={() => setPieTooltip(null)}
                          />
                        );
                      });
                  })()
                ) : (
                  <circle cx="90" cy="90" r="56" fill="transparent" stroke="#e5e7eb" strokeWidth="30" />
                )}
                <circle cx="90" cy="90" r="41" fill="#fff" />
              </svg>
              {pieTooltip && (
                <div className="custodian-chart-tooltip" style={{ left: pieTooltip.x, top: pieTooltip.y }}>
                  {pieTooltip.text}
                </div>
              )}
            </div>
            <ul className="custodian-condition-legend">
              {conditionSegments.map((segment) => (
                <li
                  key={`legend-${segment.key}`}
                  className={activeConditionFilter === segment.key ? 'active' : ''}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleConditionFilter(segment.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleConditionFilter(segment.key);
                    }
                  }}
                >
                  <span className={`dot ${segment.key}`}></span>
                  <span>{segment.label}</span>
                  <strong>{segment.value}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="custodian-panel">
          <h3>Assets by Classification ({selectedConditionLabel})</h3>
          <div className="custodian-bar-chart">
            <div className="custodian-bar-y-axis">
              {barTicks.map((tick, idx) => (
                <span
                  key={`tick-${idx}`}
                  style={{ bottom: `${BAR_LABEL_SPACE + (tick / barAxisMax) * BAR_PLOT_HEIGHT}px` }}
                >
                  {tick}
                </span>
              ))}
            </div>
            <div className="custodian-bars">
              {barTicks
                .filter((tick) => tick > 0)
                .map((tick, idx) => (
                  <span
                    key={`grid-${idx}`}
                    className="custodian-bar-grid-line"
                    style={{ bottom: `${BAR_LABEL_SPACE + (tick / barAxisMax) * BAR_PLOT_HEIGHT}px` }}
                  ></span>
              ))}
            {filteredClassificationData.length > 0 ? (
              filteredClassificationData.map((item, index) => {
                const total = Number(item.total || 0);
                const barHeight = maxClassification > 0 ? Math.max(12, Math.round((total / barAxisMax) * 100)) : 0;
                return (
                  <div className="custodian-bar-item" key={`${item.classification_name}-${index}`}>
                    <div className="custodian-bar-plot">
                      <span
                        className="custodian-bar-fill"
                        style={{ height: `${barHeight}%` }}
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.closest('.custodian-bars').getBoundingClientRect();
                          setBarTooltip({
                            x: e.clientX - rect.left + 8,
                            y: e.clientY - rect.top - 14,
                            title: item.classification_name,
                            value: total
                          });
                        }}
                        onMouseLeave={() => setBarTooltip(null)}
                      ></span>
                    </div>
                    <div className="custodian-bar-label">{item.classification_name}</div>
                  </div>
                );
              })
            ) : (
              <p className="custodian-empty">No classification data available for {selectedConditionLabel}.</p>
            )}
            {barTooltip && (
              <div className="custodian-chart-tooltip" style={{ left: barTooltip.x, top: barTooltip.y }}>
                <div>{barTooltip.title}</div>
                <div>Assets : {barTooltip.value}</div>
              </div>
            )}
            </div>
          </div>
        </div>
      </div>

      <div className="custodian-lower-grid">
        <div className="custodian-panel">
          <div className="custodian-section-head">
            <div>
              <h3>Accountability Overview</h3>
              <p>End users with the most active issued assets</p>
            </div>
          </div>
          <div className="custodian-accountability-list">
            {topAccountableUsers.length > 0 ? (
              topAccountableUsers.map((user, index) => {
                const count = Number(user.issued_count || 0);
                const width = Number(stats.issued_assets || 0) > 0 ? Math.max(8, Math.round((count / Number(stats.issued_assets || 0)) * 100)) : 0;
                return (
                  <button
                    type="button"
                    className="custodian-accountability-item"
                    key={`${user.user_id || user.full_name}-${index}`}
                    onClick={() => onNavigate?.('issuance', { tab: 'issued' })}
                  >
                    <span className="custodian-accountability-rank">{index + 1}</span>
                    <span className="custodian-accountability-main">
                      <strong>{user.full_name || 'Unassigned user'}</strong>
                      <small>Since {formatDate(user.earliest_issue_date)}</small>
                      <span className="custodian-accountability-track">
                        <span style={{ width: `${Math.min(100, width)}%` }}></span>
                      </span>
                    </span>
                    <b>{count}</b>
                  </button>
                );
              })
            ) : (
              <p className="custodian-empty">No active accountability records.</p>
            )}
          </div>
        </div>

      <div className="custodian-panel custodian-records-panel">
        <div className="custodian-records-head">
          <h3>Recent Issuance Records</h3>
          <button type="button" className="custodian-view-all" onClick={() => onNavigate?.('issuance', { tab: 'issued' })}>
            View all <i className="fas fa-arrow-right"></i>
          </button>
        </div>
        <div className="custodian-table-wrap">
          <table className="custodian-table">
            <thead>
              <tr>
                <th>Reference No.</th>
                <th>Type</th>
                <th>Asset</th>
                <th>Issued To</th>
                <th>Office</th>
                <th>Date Issued</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentIssuance.length > 0 ? (
                recentIssuance.map((item, index) => (
                  <tr key={`${item.reference_no || 'ref'}-${index}`}>
                    <td className="ref-no">{item.reference_no || '-'}</td>
                    <td><span className="type-pill">{item.reference_type || 'Issuance'}</span></td>
                    <td>{item.asset_name || '-'}</td>
                    <td>{item.issued_to || '-'}</td>
                    <td>{item.office_name || '-'}</td>
                    <td>{formatDate(item.date_issued)}</td>
                    <td><span className="status-pill">{item.status_label || 'Active'}</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" className="custodian-empty-row">No issuance records found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
};

export default Dashboard;
