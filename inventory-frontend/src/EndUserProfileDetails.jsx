import { useRef } from 'react';
import './EndUserProfile.css';

const displayValue = value => {
  const text = String(value ?? '').trim();
  return !text || text.toLowerCase() === 'n/a' ? 'Not provided' : text;
};

export default function EndUserProfileDetails({ user, previewUrl, picture, loading, onPictureChange, onSave, onCancel }) {
  const fileInput = useRef(null);
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Your profile';
  const initials = [user.first_name, user.last_name].filter(Boolean).map(value => value.trim().charAt(0)).join('').toUpperCase() || 'U';
  const groups = [
    { title: 'Personal information', fields: [['First name', user.first_name], ['Middle name (optional)', user.middle_name], ['Last name', user.last_name]] },
    { title: 'Account details', fields: [['Username', user.username], ['Position', user.position], ['Designated role', user.user_type]] },
    { title: 'Contact information', fields: [['Contact number', user.contact_number], ['Email', user.email]] },
  ];

  return (
    <div className="settings-panel enduser-profile-card">
      <form className="enduser-profile-summary" onSubmit={onSave}>
        <div className="enduser-profile-avatar">
          {previewUrl ? <img src={previewUrl} alt={`${name}'s profile`} /> : <span aria-label="Profile initials">{initials}</span>}
        </div>
        <div className="enduser-profile-identity">
          <h3>{name}</h3>
          <div className="enduser-profile-meta">
            <span className="enduser-profile-role">{user.user_type || 'End User'}</span>
            {user.username && <span>@{user.username}</span>}
          </div>
          <p>Your personal information and account details.</p>
        </div>
        <div className="enduser-profile-photo-controls">
          <input ref={fileInput} id="enduser-profile-photo" type="file" accept="image/jpeg,image/png,image/gif" onChange={onPictureChange} hidden disabled={loading} />
          <button type="button" className="enduser-profile-button" onClick={() => fileInput.current?.click()} disabled={loading} aria-describedby="enduser-photo-hint">
            <i className="fas fa-camera" aria-hidden="true"></i> Change Photo
          </button>
          <p id="enduser-photo-hint">JPG, PNG, or GIF. Max 2 MB.</p>
        </div>
        {picture && <div className="enduser-profile-photo-pending" role="status">
          <p><strong>Photo ready to save</strong><span>{picture.name}</span></p>
          <div className="enduser-profile-actions">
            <button type="button" className="enduser-profile-button" disabled={loading} onClick={onCancel}>Cancel</button>
            <button type="submit" className="enduser-profile-button primary" disabled={loading}>{loading ? 'Saving…' : 'Save Photo'}</button>
          </div>
        </div>}
      </form>
      <div className="enduser-profile-note">
        <i className="fas fa-info-circle" aria-hidden="true"></i>
        <p>You can update your photo and password here. To correct your personal or account details, contact your administrator.</p>
      </div>
      {groups.map(group => <section className="enduser-profile-detail-section" key={group.title}>
        <h4>{group.title}</h4>
        <dl className="enduser-profile-details">
          {group.fields.map(([label, value]) => <div key={label}>
            <dt>{label}</dt>
            <dd className={displayValue(value) === 'Not provided' ? 'not-provided' : undefined}>{displayValue(value)}</dd>
          </div>)}
        </dl>
      </section>)}
    </div>
  );
}
