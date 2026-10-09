import PageTitleCard from '../PageTitleCard';
/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from 'react';

const STATUS_TONES = {
  active: 'blue',
  ongoing: 'blue',
  completed: 'green',
  valid: 'green',
  approved: 'green',
  confirmed: 'green',
  open: 'yellow',
  pending: 'yellow',
  needs: 'yellow',
  review: 'yellow',
  reinspection: 'yellow',
  recheck: 'yellow',
  discrepancy: 'red',
  rejected: 'red',
  mismatch: 'red',
  missing: 'red'
};

export const formatDate = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString();
};

export const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString();
};

export const getStatusTone = (label = '', fallback = 'blue') => {
  const normalized = String(label).trim().toLowerCase();
  const match = Object.entries(STATUS_TONES).find(([key]) => normalized.includes(key));
  return match ? match[1] : fallback;
};

export const getInventorySessionTone = (label = '') => ({
  planned: 'blue', ongoing: 'green', paused: 'yellow', completed: 'gray', cancelled: 'gray'
}[String(label).trim().toLowerCase()] || 'gray');

export const getSessionScanningMessage = (label, inventoryStatus) => {
  const status = String(label).trim().toLowerCase();
  if (['completed', 'cancelled'].includes(status)) return 'This session is closed for scanning.';
  if (Number(inventoryStatus) === 16) return 'Scanning blocked: main inventory paused.';
  if (Number(inventoryStatus) !== 13) return 'Scanning blocked: main inventory must be ongoing.';
  if (status === 'planned') return 'Start this session to enable scanning.';
  if (status === 'paused') return 'Resume this session to enable scanning.';
  return 'Helpers can scan in this session.';
};

export const usePageReady = (delay = 320) => {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), delay);
    return () => window.clearTimeout(timer);
  }, [delay]);

  return loading;
};

export const usePanelToast = () => {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return {
    toast,
    showToast: (message, type = 'success') => {
      setToast({ id: Date.now(), message, type });
    },
    clearToast: () => setToast(null)
  };
};

export const InventoryPageHeader = ({ icon, title, subtitle, actions }) => (
  <PageTitleCard className="dashboard-header-main custodian-page-header inventory-role-header">
    <div>
      <h1 className="dashboard-title">
        {icon ? <i className={icon}></i> : null} {title}
      </h1>
      <p className="dashboard-subtitle">{subtitle}</p>
    </div>
    {actions ? <div className="inventory-header-actions">{actions}</div> : null}
  </PageTitleCard>
);

export const InventorySummaryCards = ({ cards }) => (
  <div className="custodian-kpi-grid inventory-role-kpi-grid">
    {cards.map((card) => (
      <div
        className={`custodian-kpi-card inventory-kpi-card ${card.tone || ''} ${card.onClick ? 'is-clickable' : ''} ${card.active ? 'is-active' : ''}`}
        key={card.key}
        role={card.onClick ? 'button' : undefined}
        tabIndex={card.onClick ? 0 : undefined}
        onClick={card.onClick}
        onKeyDown={card.onClick ? (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            card.onClick();
          }
        } : undefined}
      >
        <div className="custodian-kpi-head">
          <div>
            <p>{card.title}</p>
            <h3 className={`inventory-kpi-value ${String(card.value).length > 12 ? 'compact' : ''}`}>{card.value}</h3>
            {card.caption ? <span className="inventory-kpi-caption">{card.caption}</span> : null}
          </div>
          <span className={`custodian-kpi-icon ${card.tone}`}>
            <i className={card.icon}></i>
          </span>
        </div>
        {card.showProgress !== false && <div className="custodian-kpi-track">
          <span className={`custodian-kpi-fill ${card.tone}`} style={{ width: `${Math.min(100, Math.max(20, Number(card.percent || 40)))}%` }}></span>
        </div>}
      </div>
    ))}
  </div>
);

export const InventoryStatusBadge = ({ label, tone }) => (
  <span className={`inventory-status-badge ${tone || getStatusTone(label)}`}>{label}</span>
);

export const InventoryToast = ({ toast }) =>
  toast ? (
    <div className={`toast-notification ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>
      <i className={`fas ${toast.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'}`}></i>
      <span>{toast.message}</span>
    </div>
  ) : null;

export const InventoryConfirmModal = ({
  open,
  title,
  message,
  confirmLabel,
  confirmTone = 'btn-blue',
  confirmDisabled = false,
  noteLabel = '',
  noteValue = '',
  onNoteChange,
  notePlaceholder = '',
  noteRequired = false,
  children,
  onConfirm,
  onClose
}) => {
  if (!open) return null;

  return (
    <div className="modal-overlay confirm-overlay" onClick={onClose}>
      <div className="modal-card confirm-modal inventory-confirm-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button type="button" className="close-btn" onClick={onClose}>
            <i className="fas fa-times"></i>
          </button>
        </div>
        <div className="modal-body">
          <p className="confirm-modal-message">{message}</p>
          {children}
          {onNoteChange ? (
            <div className="form-group" style={{ marginTop: '12px' }}>
              <label>
                {noteLabel || 'Remarks'}
                {noteRequired ? <span className="text-red"> *</span> : null}
              </label>
              <textarea
                className="form-control"
                rows="3"
                value={noteValue}
                onChange={(event) => onNoteChange(event.target.value)}
                placeholder={notePlaceholder || 'Write your remarks here'}
              ></textarea>
            </div>
          ) : null}
        </div>
        <div className="modal-footer inventory-modal-actions">
          <button type="button" className="btn btn-gray" onClick={onClose}>Cancel</button>
          <button type="button" className={`btn ${confirmTone}`} onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
};

export const InventoryEmptyState = ({ icon, title, description, onIconClick, iconLabel }) => (
  <div className="inventory-empty-state">
    {onIconClick ? (
      <button
        type="button"
        className="inventory-empty-icon inventory-empty-icon-button"
        onClick={onIconClick}
        aria-label={iconLabel || title}
        title={iconLabel || title}
      >
        <i className={icon}></i>
      </button>
    ) : (
      <span className="inventory-empty-icon">
        <i className={icon}></i>
      </span>
    )}
    <h3>{title}</h3>
    <p>{description}</p>
  </div>
);

export const InventoryNotificationList = ({ items, emptyText = 'No notifications available.' }) => (
  <div className="inventory-notification-list">
    {items.length > 0 ? (
      items.map((item) => (
        <div className="inventory-notification-card" key={item.id}>
          <div className="inventory-notification-head">
            <strong>{item.title}</strong>
            <InventoryStatusBadge label={item.tone === 'green' ? 'Completed' : item.tone === 'red' ? 'Needs Review' : item.tone === 'yellow' ? 'Pending' : 'Active'} tone={item.tone} />
          </div>
          <p>{item.body}</p>
          <small>{formatDateTime(item.date)}</small>
        </div>
      ))
    ) : (
      <div className="inventory-table-state">{emptyText}</div>
    )}
  </div>
);
