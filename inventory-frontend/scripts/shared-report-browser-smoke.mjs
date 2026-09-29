// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/shared-report-browser-smoke.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const browserPath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
assert.ok(browserPath, 'Set CHROMIUM_PATH to a local Chromium executable.');
const root = process.cwd();
const fixture = await mkdtemp(path.join(root, '.shared-report-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-shared-report-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-shared-report-layout-')) : null;
async function screenshot(name) {
  if (!screenshots) return;
  const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  await writeFile(path.join(screenshots, `${name}.png`), Buffer.from(data, 'base64'));
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error(`Timed out: ${label}`);
}
function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(Error('Browser timed out: ' + method)); }, 15000);
    pending.set(id, { resolve: value => { clearTimeout(timeout); resolve(value); }, reject: error => { clearTimeout(timeout); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.text + ': ' + response.exceptionDetails.exception?.description);
  return response.result.value;
}
const click = text => evaluate(`(() => { const item = [...document.querySelectorAll('button')].find(element => element.textContent.trim() === ${JSON.stringify(text)}); if (!item) throw Error('Missing button: ' + ${JSON.stringify(text)}); item.click(); })()`);
const visible = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
const input = (id, value) => evaluate(`(() => { const element = document.getElementById(${JSON.stringify(id)}); if (!element) throw Error('Missing input'); const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('input', {bubbles:true})); element.dispatchEvent(new Event('change', {bubbles:true})); })()`);

try {
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import SharedUnserviceableReports from '/src/SharedUnserviceableReports.jsx';
import DisposalSummary from '/src/DisposalSummary.jsx';
import UnserviceableReports from '/src/UnserviceableReports.jsx';
import Reports from '/src/Reports.jsx';
import '/src/App.css';
window.smoke = { posts: [], printed: '', gets: [], missing: false };
const report = { id: 1, version: 5, report_number: 'SHARED-20260929-DEMO', status: 'completed', form_type: 'ppe', stage: 'disposed', as_at: '2026-09-29',
fields: { entity: 'Bohol Island State University - Candijay Campus', station: 'Candijay Campus', fund_cluster: 'GF', accountable_officer: 'Carla Inventory', designation: 'Inventory Officer', approved_by: 'Maria Santos', approver_designation: 'Campus Director', inspector: 'Ana Inspector', witness: 'Leo Witness' },
rows: [{ asset_id: 1, property_number: 'BISU-2026-16', article_name: 'Laptop', description: 'Faculty workstation', quantity: 1, asset_value: 55000, date_acquired: '2024-01-15', depreciation: 55000, impairment: null, clerk_condition_id: 5, inspector_condition_id: 5, inspection_findings: 'Main board damaged; repair is not economical.', unserviceable_reason: 'Repeated power failures', mode_of_disposal: 'Sale', date_disposed: '2026-09-29', reference_number: 'DIS-2026-001', or_number: 'OR-001', sale_amount: 20000, appraised_value: 0 }],
acceptance: { accepted_by: 2, inspector_id: 5, inspector_name: 'Ana Inspector', scheduled_date: '2026-09-28', instructions: 'Verify condition and identity.' }, people: { 2: 'Juan Dela Cruz' },
history: [{ version: 5, action: 'complete', actor_name: 'Juan Dela Cruz', created_at: '2026-09-29' }, { version: 4, action: 'finalize', actor_name: 'Juan Dela Cruz', created_at: '2026-09-28' }, { version: 3, action: 'inspection_completed', actor_name: 'Ana Inspector', created_at: '2026-09-28' }, { version: 2, action: 'accept', actor_name: 'Juan Dela Cruz', created_at: '2026-09-27' }, { version: 1, action: 'submit', actor_name: 'Carla Inventory', created_at: '2026-09-26' }] };
window.smoke.report = report;
report.batch = { name: 'September equipment batch', confirmed_at: '2026-09-29' };
report.rows[0].inventory_session_name = 'Annual Inventory'; report.rows[0].fund_source = 'GF'; report.rows[0].form_type = 'ppe';
const eligible = [report.rows[0], { ...report.rows[0], asset_id: 2, property_number: 'P2' }, { ...report.rows[0], asset_id: 3, property_number: 'P3', fund_source: 'STF' }];
const summary = [{ ...report.rows[0], disposal_id: 1, reports: [{ kind: 'shared', id: 1, form_type: 'ppe', version: 4, report_number: report.report_number, batch_name: report.batch.name, status: 'completed', accountable_officer: 'Carla Inventory', station: 'Candijay' }, { kind: 'saved', id: 2, form_type: 'ppe', report_number: 'IIRUP-SECOND', status: 'completed', accountable_officer: 'Carla Inventory', station: 'Candijay' }, { kind: 'shared', id: 3, form_type: 'semi', version: 5, report_number: 'SHARED-SEMI', status: 'completed', accountable_officer: 'Carla Inventory', station: 'Candijay' }] }, { ...report.rows[0], disposal_id: 2, property_number: 'P3', fund_source: 'STF', date_disposed: '2026-08-01', sale_amount: null, reports: [] }];
axios.get = async (url, config = {}) => {
 window.smoke.gets.push({ url, params: config.params });
 if (config.params?.mode === 'eligible' && url.endsWith('/shared-unserviceable-reports')) return { data: { rows: eligible, automatic_groups: [{key: 'auto-group:1', part: 1, inventory_session_name: 'Annual Inventory', fund_source: 'GF', form_type: 'ppe', recorded_holder: '', rows: eligible.filter(row => row.fund_source === 'GF')}] } };
 if (config.params?.mode === 'disposal-summary') return { data: { rows: summary } };
 if (config.params?.id) { const data = structuredClone(report); if (Number(config.params.version) === 4) { data.version = 4; data.status = 'finalized'; data.stage = 'candidate'; delete data.rows[0].date_disposed; delete data.rows[0].sale_amount; delete data.rows[0].mode_of_disposal; } if (config.params.id === 2) data.report_number = 'IIRUP-SECOND'; if (config.params.id === 3) { data.report_number = 'SHARED-SEMI'; data.form_type = 'semi'; } return { data }; }
 const list = window.smoke.missing ? [] : [{ ...report, accountable_officer: report.fields.accountable_officer }];
 if (url.endsWith('/shared-unserviceable-reports')) list.push({ ...report, id: 3, form_type: 'semi', report_number: 'SHARED-SEMI' });
 else list.push({ ...report, id: 2, report_number: 'IIRUP-SECOND' });
 return { data: { reports: list, rows: eligible, inspectors: window.smoke.inspectors || [], sessions: [], defaults: {station: 'Candijay Campus'}, prepared_by: {user_id: 4, name: 'Carla Inventory'}, officers: [{user_id: 7, name: 'Officer Santos', office_name: 'Library'}], funds: [{fund_code: 'GF', fund_name: 'General Fund'}, {fund_code: 'STF', fund_name: 'Special Trust Fund'}, {fund_code: 'NEW', fund_name: 'New registered fund'}] } };
};
axios.post = async (url, payload) => { window.smoke.posts.push(payload); if (payload.action === 'accept') { report.status = 'inspection'; report.acceptance = { ...report.acceptance, scheduled_date: payload.scheduled_date, instructions: payload.instructions }; return { data: structuredClone(report) }; } Object.assign(report, { fields: payload.fields, rows: payload.items || report.rows, ...(payload.automatic_group ? {automatic_group: {key: payload.automatic_group, inventory_session_name: 'Annual Inventory'}, batch: payload.batch} : {}) }); return { data: structuredClone(report) }; };
window.open = () => ({ opener: null, document: { write: html => { window.smoke.printed = html; }, close() {} }, focus() {}, print() {} });
function ConnectedReports() {
 const [page, setPage] = useState('summary'); const [target, setTarget] = useState(null);
 const navigate = (next, options = {}) => { if (options.report) setTarget(current => ({ ...options.report, returnTo: options.returnTo, key: (current?.key || 0) + 1 })); setPage(next === 'reports' ? 'reports' : 'summary'); };
 return <><div hidden={page !== 'summary'}><DisposalSummary onNavigate={navigate} /></div>{target && <div hidden={page !== 'reports'}><Reports userType="Property Custodian" navigationTarget={target} onNavigate={navigate} isActive={page === 'reports'} /></div>}</>;
}
function App() { const [mode, setMode] = useState('custodian'); window.smoke.switchMode = next => { report.status = next === 'draft' ? 'draft' : next === 'review' ? 'inspected' : next.startsWith('assignment') ? 'submitted' : 'completed'; setMode(next); }; return <main style={{ padding: 20, boxSizing: 'border-box', height: '100vh', overflow: 'auto' }}>{mode === 'summary' ? <ConnectedReports /> : mode === 'direct' ? <UnserviceableReports stage="disposed" /> : <SharedUnserviceableReports key={mode} role={mode === 'draft' ? 'Clerk Inventory' : 'Property Custodian'} unified={mode === 'draft'} />}</main>; }
createRoot(document.getElementById('root')).render(<App />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 4189 }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'browser startup');
  const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(item => item.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once:true }); socket.addEventListener('error', reject, { once:true }); });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    const promise = pending.get(message.id);
    if (promise) { pending.delete(message.id); if (message.error) promise.reject(new Error(message.error.message)); else promise.resolve(message.result); }
  });
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width:1280, height:900, deviceScaleFactor:1, mobile:false });
  const address = server.httpServer.address();
  await command('Page.navigate', { url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html` });

  await until(() => visible('Open report'), 'report list');
  await evaluate(`document.querySelector('.disposal-action').click()`);
  await until(() => visible('Total acquisition cost'), 'completed document');
  assert.equal(await evaluate(`document.querySelectorAll('.shared-report-document input').length`), 0);
  assert.equal(await evaluate(`document.querySelectorAll('.report-document-table th').length`), 5);
  assert.ok(await visible('Juan Dela Cruz'));
  assert.ok(await visible('\u20b155,000.00'));
  assert.ok(await visible('\u20b10.00'));
  assert.ok(await visible('Not recorded'));
  assert.equal(await evaluate(`document.querySelectorAll('.report-detail-tools button').length`), 2);
  for (const width of [1440, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:1000, deviceScaleFactor:1, mobile:width < 600 });
    await delay(150);
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'page must fit viewport');
    assert.ok(await evaluate(`document.querySelector('main').scrollWidth <= innerWidth + 1`), 'content must not overflow page');
    assert.ok(await evaluate(`document.querySelector('.report-document-table-scroll').getBoundingClientRect().right <= innerWidth`), 'table scroll stays within viewport');
    await screenshot('completed-' + width);
  }
  await click('Preview original format');
  await until(() => evaluate(`Boolean(document.querySelector('iframe')?.contentDocument?.querySelector('.unserviceable-sheet'))`), 'original print preview');
  await click('Print / Save PDF');
  assert.ok(await evaluate(`window.smoke.printed.includes('OR-001') && window.smoke.printed.includes('20,000.00')`), 'print uses original saved values');
  await evaluate(`document.querySelector('details summary').click()`);
  await evaluate(`[...document.querySelectorAll('details button')].find(button => button.textContent.startsWith('Version 4')).click()`);
  await until(() => visible('Historical version'), 'historical report');
  assert.equal(await evaluate(`document.querySelectorAll('.report-timeline li').length`), 4, 'historical timeline excludes later events');
  assert.ok(await visible('Disposal not recorded'));
  assert.equal(await evaluate(`document.querySelectorAll('.shared-report-document input').length`), 0);
  await evaluate(`window.smoke.switchMode('review')`);
  await until(() => visible('Open report'), 'custodian review list');
  await evaluate(`document.querySelector('.disposal-action').click()`);
  await until(() => visible('Final report header'), 'editable final header');
  assert.ok(await evaluate(`[...document.querySelectorAll('.unserviceable-fields input')].some(input => !input.disabled)`));
  assert.ok(await visible('Finalize report snapshot'));
  await evaluate(`window.smoke.switchMode('draft')`);
  await until(() => visible('Continue Editing'), 'clerk drafts');
  await click('Continue Editing');
  await until(() => visible('Save draft'), 'draft editor');
  assert.ok(await evaluate(`Boolean(document.querySelector('dialog .preparation-meta'))`), 'preparer and station are plain metadata');
  assert.equal(await evaluate(`document.querySelectorAll('dialog label').length && [...document.querySelectorAll('dialog label')].some(label => label.textContent.trim() === 'Station' && label.querySelector('input'))`), false, 'station has no editable input');
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog option')].some(option => option.value === 'NEW' && option.textContent.includes('New registered fund'))`), 'registered funds appear even without eligible assets');
  assert.ok(await evaluate(`Boolean(document.querySelector('dialog[open] input[type="number"]:not(:disabled)'))`));
  assert.ok(await visible('Remove'));
  await command('Emulation.setDeviceMetricsOverride', { width:390, height:800, deviceScaleFactor:1, mobile:true });
  assert.ok(await evaluate(`document.querySelector('dialog').getBoundingClientRect().width <= innerWidth`));
  assert.equal(await evaluate('window.smoke.posts.length'), 0, 'viewing and printing never writes records');
  assert.ok(await visible('1. Report details'));
  assert.ok(await visible('2. Select assets'));
  assert.ok(await visible('3. Review and submit'));
  assert.ok(await evaluate(`document.querySelector('dialog datalist option').textContent === 'Library'`), 'officer options show office');
  assert.ok(await evaluate(`document.querySelector('dialog .preparation-picker').innerText.includes('Annual Inventory')`), 'asset picker shows source session');
  await evaluate(`document.querySelector('dialog input[list]').id = 'officer-input'`);
  await input('officer-input', '');
  assert.ok(await visible('Enter the officer responsible for these assets.'));
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Submit for review').disabled`));
  await input('officer-input', 'External Accountable Officer');
  for (const width of [1440, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:900, deviceScaleFactor:1, mobile:width < 600 });
    await delay(150);
    assert.ok(await evaluate(`document.querySelector('dialog').scrollWidth <= innerWidth`), 'preparation fits viewport');
    assert.ok(await evaluate(`document.querySelector('.report-workspace-footer').getBoundingClientRect().bottom <= innerHeight`), 'actions stay in viewport');
    await screenshot('preparation-' + width);
  }
  await evaluate(`document.querySelector('dialog .preparation-picker-tools input').id = 'asset-search'`);
  await input('asset-search', 'P2');
  assert.equal(await evaluate(`document.querySelectorAll('dialog .preparation-picker tbody tr').length`), 1);
  await evaluate(`document.querySelector('dialog .preparation-picker input[type=checkbox]').click()`);
  await until(() => visible('2 assets selected'), 'checkbox adds asset');
  await evaluate(`document.querySelector('dialog .preparation-picker input[type=checkbox]').click()`);
  await input('asset-search', '');
  await click('Save draft');
  await until(() => evaluate('window.smoke.posts.length === 1'), 'draft save');
  assert.equal(await evaluate('window.smoke.posts[0].action'), 'save');
  await until(() => visible('Add all matching assets (1)'), 'matching-fund assets');
  await click('Add all matching assets (1)');
  await until(() => evaluate(`document.querySelectorAll('dialog .unserviceable-items tbody tr').length === 2`), 'multiple assets in one report');
  assert.equal(await evaluate(`document.querySelector('dialog').innerText.includes('P3')`), false, 'other fund excluded');
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Submit for review').disabled`));
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  assert.ok(await evaluate(`![...document.querySelectorAll('dialog button')].find(b => b.textContent === 'Submit for review').disabled`));
  await click('Submit for review');
  await until(() => evaluate('window.smoke.posts.length === 2'), 'batch submitted');
  assert.equal(await evaluate('window.smoke.posts[1].items.length'), 2);
  assert.equal(await evaluate('window.smoke.posts[1].batch.confirmed'), true);
  await click('Close');
  await until(() => visible('Unserviceable asset lists'), 'automatic report lists');
  await click('Review report list');
  await until(() => visible('2. Unserviceable asset list'), 'automatic review form');
  assert.ok(await visible('2 assets included automatically'));
  assert.equal(await evaluate(`document.querySelectorAll('dialog .preparation-picker input[type=checkbox]').length`), 0, 'automatic list has no asset selection');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].some(button => button.textContent === 'Remove')`), false);
  assert.ok(await evaluate(`document.querySelector('dialog input[list]').value === ''`), 'holder never silently becomes accountable officer');
  await evaluate(`document.querySelector('dialog input[list]').id = 'automatic-officer'`);
  await input('automatic-officer', 'Confirmed Accountable Officer');
  await evaluate(`document.querySelector('dialog .preparation-picker-tools input').id = 'automatic-search'`);
  await input('automatic-search', 'P2');
  assert.equal(await evaluate(`document.querySelectorAll('dialog .preparation-picker tbody tr').length`), 1);
  assert.ok(await visible('2 assets included automatically'), 'search never changes report membership');
  await click('Save draft');
  await until(() => evaluate(`window.smoke.posts.at(-1).automatic_group === 'auto-group:1'`), 'automatic draft saved');
  await until(() => visible('Refresh automatic list'), 'saved automatic draft');
  await click('Refresh automatic list');
  await until(() => evaluate(`!document.querySelector('dialog').querySelector('fieldset').disabled`), 'automatic list refreshed');
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  await click('Submit for review');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'submit' && window.smoke.posts.at(-1).automatic_group === 'auto-group:1'`), 'automatic list submitted manually');
  assert.equal(await evaluate(`window.smoke.posts.at(-1).items.length`), 2, 'complete automatic list submitted');
  await evaluate(`window.smoke.switchMode('summary')`);
  await until(() => visible('Consolidated disposal summary'), 'summary');
  await until(() => evaluate(`document.querySelector('.report-summary dd')?.textContent === '2'`), 'distinct disposal totals');
  assert.ok(await visible('IIRUP-SECOND'));
  assert.ok(await visible('No linked report recorded'));
  assert.equal(await evaluate(`document.querySelectorAll('.report-summary dd')[1].textContent`), '\u20b120,000.00');
  for (const width of [1440, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:1000, deviceScaleFactor:1, mobile:width < 600 });
    assert.ok(await evaluate(`document.querySelector('main').scrollWidth <= innerWidth + 1`), 'summary fits viewport');
    await screenshot('summary-' + width);
  }
  await evaluate(`document.querySelectorAll('.shared-report-toolbar select')[0].id = 'summary-fund'`);
  await input('summary-fund', 'GF');
  await until(() => evaluate(`document.querySelector('.report-summary dd').textContent === '1'`), 'fund filter');
  await click('SHARED-20260929-DEMO');
  await until(() => visible('Showing saved report details.'), 'Reports page opens');
  assert.ok(await visible('Version 4. Showing saved report details.'));
  assert.ok(await evaluate(`Boolean(document.querySelector('[aria-label="Appendix 74 form"]'))`));
  await click('Print / Save PDF');
  assert.ok(await evaluate(`window.smoke.printed.includes('Version 4') && !window.smoke.printed.includes('OR-001')`), 'prints linked historical snapshot');
  await click('Back to Disposal Summary');
  assert.equal(await evaluate(`document.getElementById('summary-fund').value`), 'GF', 'return preserves filter');
  assert.equal(await evaluate(`document.querySelector('.report-summary dd').textContent`), '1');
  await click('SHARED-SEMI');
  await until(() => visible('SHARED-SEMI - Version 5. Showing saved report details.'), 'second target switches report and form');
  assert.ok(await evaluate(`Boolean(document.querySelector('[aria-label="Annex A.10 form"]'))`));
  await click('Back to Disposal Summary');
  await click('IIRUP-SECOND');
  await until(() => visible('IIRUP-SECOND - Version 5. Showing saved report details.'), 'saved report opens');
  assert.ok(await evaluate(`window.smoke.gets.some(r => r.params?.id === 2 && r.url.endsWith('/unserviceable-reports') && !r.params.version)`), 'saved report uses saved endpoint without workflow version');
  await click('Back to Disposal Summary');
  await evaluate(`window.smoke.missing = true`);
  await click('SHARED-20260929-DEMO');
  await until(() => visible('The selected report (SHARED-20260929-DEMO) is unavailable.'), 'missing link warning');
  assert.equal(await evaluate(`document.querySelectorAll('.unserviceable-inline-report').length`), 0, 'missing target never falls back to another report');
  assert.ok(await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Print / Save PDF').disabled`));
  await evaluate(`window.smoke.missing = false`);
  await evaluate(`document.querySelector('.unserviceable-report-filters button').click()`);
  await until(() => visible('Version 4. Showing saved report details.'), 'refresh retries exact linked report');
  await click('Back to Disposal Summary');
  await evaluate(`window.smoke.inspectors = [{user_id: 5, first_name: 'Ana', last_name: 'Inspector'}]; window.smoke.switchMode('assignment-one')`);
  await until(() => visible('Open report'), 'submitted report');
  await evaluate(`document.querySelector('.disposal-action').click()`);
  await until(() => visible('Automatically selected: your only active Inspector.'), 'single inspector automatically selected');
  assert.equal(await evaluate(`document.querySelector('fieldset input[type=date]').value`), '', 'schedule starts blank');
  await evaluate(`document.querySelector('fieldset textarea').id = 'assignment-instructions'`);
  await input('assignment-instructions', 'Verify asset identity and condition.');
  assert.ok(await evaluate(`![...document.querySelectorAll('button')].find(b => b.textContent === 'Accept / Assign Remaining Inspections').disabled`), 'blank schedule allows assignment');
  await click('Accept / Assign Remaining Inspections');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'accept'`), 'assignment posted');
  assert.equal(await evaluate(`window.smoke.posts.at(-1).scheduled_date`), null);
  assert.equal(await evaluate(`window.smoke.posts.at(-1).inspector_id`), '5');
  await until(() => visible('Not scheduled'), 'unscheduled report label');
  await evaluate(`window.smoke.inspectors = [{user_id: 5, first_name: 'Ana', last_name: 'Inspector'}, {user_id: 6, first_name: 'Ben', last_name: 'Inspector'}]; window.smoke.switchMode('assignment-many')`);
  await until(() => visible('Open report'), 'multiple inspector report list');
  await evaluate(`document.querySelector('.disposal-action').click()`);
  await until(() => visible('Inspection schedule (optional)'), 'assignment form');
  await evaluate(`document.querySelector('fieldset textarea').id = 'assignment-instructions'`);
  await input('assignment-instructions', 'Verify');
  assert.ok(await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Accept / Assign Remaining Inspections').disabled`), 'multiple inspectors require a choice');
  await evaluate(`document.querySelector('fieldset select').id = 'assignment-inspector'`);
  await input('assignment-inspector', '6');
  assert.ok(await evaluate(`![...document.querySelectorAll('button')].find(b => b.textContent === 'Accept / Assign Remaining Inspections').disabled`));
  await evaluate(`window.smoke.inspectors = []; window.smoke.switchMode('assignment-none')`);
  await until(() => visible('Open report'), 'no inspector report list');
  await evaluate(`document.querySelector('.disposal-action').click()`);
  await until(() => visible('No active Inspector is available.'), 'missing inspector warning');
  assert.ok(await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Accept / Assign Remaining Inspections').disabled`));
  await evaluate(`window.smoke.switchMode('direct')`);
  await until(() => evaluate(`Boolean(document.querySelector('.paper-item-picker summary'))`), 'direct asset picker');
  await evaluate(`document.querySelector('.paper-item-picker summary').click()`);
  await until(() => visible('Select one fund to choose assets for this batch.'), 'direct batch fund required');
  await evaluate(`document.querySelectorAll('.disposal-toolbar select')[1].id = 'direct-fund'`);
  await input('direct-fund', 'GF');
  await until(() => evaluate(`document.querySelectorAll('.unserviceable-items tbody tr').length === 2`), 'direct matching fund rows');
  await evaluate(`document.querySelector('[aria-label="Select all filtered report items"]').click()`);
  await until(() => visible('2 selected'), 'bulk direct selection');
  assert.ok(await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent === 'Save Batch Report').disabled`), 'confirmation needed');
  assert.deepEqual(runtimeErrors, []);
  console.log('Passed: desktop/mobile reports and summary, original preview/print, historical views, multi-asset matching-fund batching, confirmation, draft save/submit, summary deduplication, filters, report links, and direct batch selection.');
  if (screenshots) console.log('Screenshots: ' + screenshots);

} finally {
  socket?.close();
  if (browser && browser.exitCode === null) {
    const exited = new Promise(resolve => browser.once('exit', resolve));
    browser.kill();
    await Promise.race([exited, delay(3000)]);
  }
  await server?.close();
  for (const [directory, parent] of [[fixture, root], [profile, tmpdir()]]) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(parent));
    await rm(directory, { recursive:true, force:true, maxRetries:10, retryDelay:200 });
  }
}


