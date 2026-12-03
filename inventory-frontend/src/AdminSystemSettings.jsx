import { useState } from 'react';
import LifecycleRulesSettings from './LifecycleRulesSettings';

const sections = { assets: 'Asset lifecycle', inventory: 'Physical count', security: 'Security', identity: 'System information' };
const plannedSections = { ...sections, notifications: 'Notifications' };
const unavailable = {
  inventory: [['allow_multiple_scans', 'Allow multiple scans'], ['auto_close_session_days', 'Automatic session closure'], ['allow_reopen_completed_session', 'Reopen completed sessions']],
  notifications: [['enable_email_notifications', 'Email notifications'], ['enable_in_app_notifications', 'In-app notification switch'], ['notify_asset_critical', 'Critical asset notification switch'], ['notify_issuance_submitted', 'Issuance notification switch'], ['notify_count_session_completed', 'Count completion notification switch']],
  security: [['force_password_change_days', 'Password expiry'], ['maximum_login_attempts', 'Login attempt limit'], ['session_timeout_minutes', 'Configurable session timeout'], ['enable_2fa', 'Two-factor authentication']],
  identity: [['system_name', 'Header system name'], ['contact_email', 'System contact email'], ['version_number', 'Version number override'], ['logo_url', 'Header logo override']]
};

export default function AdminSystemSettings({ settings, setSettings, dirty, loading, onSave, onDiscard }) {
  const [section, setSection] = useState('assets');
  const change = (key, value) => setSettings(previous => ({ ...previous, [key]: value }));
  return <>
    <div className="admin-category-tabs" role="group" aria-label="System settings categories">{Object.entries(sections).map(([key, title]) => <button type="button" key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{title}</button>)}</div>
    <div hidden={section !== 'assets'}><LifecycleRulesSettings /></div>
    <form onSubmit={onSave} className="admin-system-form">
      <section className={`admin-settings-section ${section === 'assets' ? 'admin-default-life' : ''}`}><h4>{section === 'assets' ? 'Useful-life fallback' : sections[section]}</h4>
        {section === 'assets' && <label>Default useful life (years)<input type="number" min="1" max="100" required value={settings.default_useful_life_years} onChange={e => change('default_useful_life_years', Number(e.target.value))} /><small>Used when neither the asset nor its classification specifies useful life.</small></label>}
        {section === 'inventory' && <label>Physical count monitoring frequency<select value={settings.physical_count_frequency} onChange={e => change('physical_count_frequency', e.target.value)}><option>Annual</option><option>Semi-Annual</option></select><small>Controls when physical-count monitoring considers an asset overdue. It does not automatically create or close sessions.</small></label>}
        {section === 'security' && <label>Minimum password length<input type="number" min="8" max="72" required value={settings.minimum_password_length} onChange={e => change('minimum_password_length', Number(e.target.value))} /><small>Enforced for password changes and newly generated temporary passwords. Existing passwords remain valid.</small></label>}
        {section === 'identity' && <label>Campus name for reports<input required value={settings.campus_name} onChange={e => change('campus_name', e.target.value)} /><small>Used by reports that read the campus setting; the application header uses its existing branding.</small></label>}
      </section>
      <div className="admin-settings-save"><span role="status">{dirty ? 'Unsaved changes' : 'All changes saved'} · Lifecycle rules use their own preview and save controls.</span><div><button type="button" className="btn btn-gray" disabled={!dirty || loading} onClick={onDiscard}>Discard changes</button><button type="submit" disabled={!dirty || loading}>{loading ? 'Saving...' : 'Save settings'}</button></div></div>
    </form>
    <details className="admin-planned-features"><summary>Planned features</summary><p>Additional configuration controls are unavailable in this version.</p><div>{Object.entries(unavailable).map(([key, items]) => <section key={key}><h4>{plannedSections[key]}</h4><ul>{items.map(([id, title]) => <li key={id}>{title}<span>Unavailable</span></li>)}</ul></section>)}</div></details>
  </>;
}
