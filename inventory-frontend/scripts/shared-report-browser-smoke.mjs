// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/shared-report-browser-smoke.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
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
let targetSession;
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
    browser.stdio[3].write(JSON.stringify({ id, method, params, ...(targetSession ? {sessionId: targetSession} : {}) }) + '\0');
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
const fill = (selector, value) => evaluate(`(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) throw Error('Missing field: ' + ${JSON.stringify(selector)}); const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('input', {bubbles:true})); element.dispatchEvent(new Event('change', {bubbles:true})); })()`);

try {
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import UnserviceableReportLibrary from '/src/UnserviceableReportLibrary.jsx';
import '/src/App.css';
window.smoke = { gets: [], posts: [], printed: '', role: 'Property Custodian', mode: 'custodian' };
const fields = { entity: 'Campus', fund_cluster: 'GF', accountable_officer: 'Accountable Officer', designation: 'Office Head', station: 'Candijay Campus' };
const source = { asset_id: 11, source_type: 'disposal_case', source_id: 90, source_label: 'Return inspection', source_context: 'legacy_inspection', existing_inspector_id: 5, property_number: 'RETURN-11', article_name: 'Laptop', description: 'Returned laptop', asset_value: 55000, quantity: 1, date_acquired: '2024-01-15', fund_source: 'GF', form_type: 'ppe', clerk_condition_id: 5, inspector_condition_id: 5, inspected_by: 5, inspection_findings: 'Board damaged', remarks: 'Return assessed unserviceable' };
const disposed = { ...source, asset_id: 12, source_id: 91, property_number: 'DISPOSED-12', mode_of_disposal: 'Sale', date_disposed: '2026-09-29', reference_number: 'DIS-001', or_number: 'OR-001', sale_amount: 20000 };
const reports = [{ id: 1, version: 2, report_number: 'COMPLETED-1', form_type: 'ppe', status: 'completed', stage: 'disposed', as_at: '2026-10-01', fields, batch: {name: 'Completed equipment'}, prepared_by: {user_id: 4, name: 'Inventory Clerk'}, rows: [disposed], history: [{version: 2, action: 'complete'}, {version: 1, action: 'finalize'}] }, {id: 2, version: 1, report_number: 'CLERK-DRAFT', form_type: 'ppe', status: 'draft', stage: 'candidate', as_at: '2026-10-01', fields, batch: {name: 'Clerk equipment'}, prepared_by: {user_id: 4, name: 'Inventory Clerk'}, rows: [{...source, source_type: 'inventory_physical_verification', source_id: 22, source_context: undefined, source_label: undefined, inventory_count_session_id: 7, inventory_session_name: 'Annual Inventory'}], history: [{version: 1, action: 'save'}]}];
window.smoke.addRecovery = kind => {
 const report = {id: reports.length + 1, version: 1, report_number: kind === 'inactive' ? 'INACTIVE-ORIGINAL' : kind === 'disposed' ? 'PARTLY-DISPOSED' : 'FINALIZED-CORRECTION', form_type: 'ppe', status: kind === 'inactive' ? 'submitted' : 'finalized', stage: 'candidate', as_at: '2026-10-01', fields, batch: {name: 'Recovery equipment'}, prepared_by: {user_id: 6, name: 'Property Custodian'}, rows: [{...source, existing_inspector_id: kind === 'inactive' ? 9 : 5}], history: [{version: 1, action: 'finalize'}], live_disposal: kind === 'disposed'};
 reports.push(report);
};
window.smoke.addSubmitted = () => reports.push({id:reports.length+1,version:1,report_number:'MINIMAL-REVIEW',form_type:'ppe',status:'submitted',stage:'candidate',as_at:'2026-10-01',fields:{...fields,designation:''},batch:{name:'Inventory 2026 / GF / PPE'},prepared_by:{user_id:4,name:'Inventory Clerk'},rows:[{...source,source_type:'inventory_physical_verification',source_id:22,source_context:undefined,existing_inspector_id:null,inspector_condition_id:null,inspected_by:null,depreciation:null,impairment:null}],history:[{version:1,action:'submit'}]});
const groups = rows => rows.map(row => ({key: row.source_type + ':' + row.source_id, source_type: row.source_type, source_label: row.source_label, part: 1, inventory_session_name: row.inventory_session_name, fund_source: row.fund_source, form_type: row.form_type, rows: [row]}));
const owner = () => window.smoke.role === 'Clerk Inventory' ? 4 : 6;
const presented = (report, version) => {
 const data = structuredClone(report);
 const historical = Boolean(version && Number(version) !== Number(report.version));
 data.workflow = {can_edit_draft: !historical && data.prepared_by.user_id === owner() && ['draft', 'returned'].includes(data.status), can_return_for_correction: !historical && ['submitted', 'inspection', 'inspected', 'finalized'].includes(data.status) && !report.live_disposal, can_finalize:data.status==='inspected', can_complete:false,is_historical: historical, total: data.rows.length, disposed: data.status === 'completed' ? data.rows.length : 0};
 if (historical) {data.version = Number(version); data.status = 'finalized'; data.stage = 'candidate'; data.rows = data.rows.map(row => ({...row, date_disposed: null, mode_of_disposal: null, sale_amount: null, or_number: null}));}
 return data;
};
axios.get = async (url, config = {}) => {
 const params = config.params || {}; window.smoke.gets.push({url, params});
 if (url.endsWith('/inventory-sessions')) return {data: {sessions: []}};
 if (!url.endsWith('/unserviceable-reports')) throw Error('Unexpected report endpoint: ' + url);
 if (params.mode === 'inspectors') {
  const report = reports.find(item => Number(item.id) === Number(params.report_id));
  const inspectors = [{user_id: 5, first_name: 'Ana', last_name: 'Inspector', is_active: true, reuse_only: false}];
  if (report?.rows.some(row => Number(row.existing_inspector_id) === 9)) inspectors.push({user_id: 9, first_name: 'Ida', last_name: 'Original Inspector', is_active: false, reuse_only: true});
  return {data: {inspectors}};
 }
 if (params.mode === 'eligible') {
  const rows = params.stage === 'disposed' ? [disposed] : window.smoke.role === 'Clerk Inventory' ? reports[1].rows : [source];
  return {data: {rows, automatic_groups: groups(rows)}};
 }
 if (params.id) return {data: presented(reports.find(report => Number(report.id) === Number(params.id)), params.version)};
 return {data: {reports: reports.map(report => ({...presented(report), accountable_officer: report.fields.accountable_officer, fund_cluster: 'GF', asset_count: 1, can_edit_draft: report.prepared_by.user_id === owner()})), defaults: {entity: 'Campus', station: 'Candijay Campus'}, funds: [{fund_code: 'GF', fund_name: 'General Fund'}], officers: [{user_id: 8, name: 'Accountable Officer'}], prepared_by: {user_id: owner(), name: window.smoke.role}}};
};
axios.post = async (url, payload) => {
 if (!url.endsWith('/unserviceable-reports')) throw Error('Unexpected write endpoint: ' + url);
 window.smoke.posts.push({url, ...structuredClone(payload)});
 if(window.smoke.failAction===payload.action)throw Object.assign(new Error('Review temporarily unavailable.'),{response:{data:{message:'Review temporarily unavailable.'}}});
 let report = reports.find(item => Number(item.id) === Number(payload.id));
 if (!report) {report = {id: reports.length + 1, version: 0, report_number: 'UNIFIED-' + (reports.length + 1), prepared_by: {user_id: owner(), name: window.smoke.role}, history: []}; reports.push(report);}
 const previousRows = report.rows || [source, disposed];
 let rows = payload.items ? payload.items.map(item => ({...previousRows.find(row => Number(row.asset_id) === Number(item.asset_id)), ...item})) : report.rows;
 if(payload.review_items)rows=rows.map(row=>({...row,...payload.review_items.find(item=>item.asset_id===row.asset_id)}));
 const previousStatus=report.status;
 report.version++;
 Object.assign(report, {form_type: payload.form_type, as_at: payload.as_at, fields: {...payload.fields, ...payload.signatories}, rows, batch: payload.batch, automatic_group: payload.automatic_group ? {key: payload.automatic_group, source_label: rows[0].source_label} : undefined});
 report.status = payload.action === 'review' ? previousStatus : payload.action === 'submit' ? 'submitted' : payload.action === 'archive_completed' ? 'completed' : payload.action === 'accept' ? rows.every(row=>row.inspected_by)?'inspected':'inspection' : payload.action === 'finalize'?'finalized':payload.action === 'return' ? 'returned' : 'draft';
 if(['review','accept','finalize'].includes(payload.action))report.custodian_review={reviewed_by:owner(),reviewed_at:'2026-12-01',accountable_officer_confirmed:true};
 report.stage = report.status === 'completed' ? 'disposed' : 'candidate';
 report.history.push({version: report.version, action: payload.action});
 return {data: presented(report)};
};
window.confirm = () => true;
window.open = () => ({opener: null, document: {write: html => {window.smoke.printed = html;}, close() {}}, focus() {}, print() {}});
function App() {
 const [mode, setMode] = useState('custodian');
 window.smoke.switchMode = next => { window.smoke.mode = next; window.smoke.role = next === 'clerk' ? 'Clerk Inventory' : 'Property Custodian'; setMode(next); };
 return <main style={{padding: 20, boxSizing: 'border-box', height: '100vh', overflow: 'auto'}}><UnserviceableReportLibrary key={mode} role={window.smoke.role} initialTarget={mode === 'historical' ? {id: 1, version: 1, formType: 'ppe', key: 99} : undefined} /></main>;
}
createRoot(document.getElementById('root')).render(<App />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 4189 }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let protocolBuffer = '';
  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data', chunk => {
    protocolBuffer += chunk;
    let boundary;
    while ((boundary = protocolBuffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(protocolBuffer.slice(0, boundary));
      protocolBuffer = protocolBuffer.slice(boundary + 1);
      if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      const promise = pending.get(message.id);
      if (promise) { pending.delete(message.id); if (message.error) promise.reject(new Error(message.error.message)); else promise.resolve(message.result); }
    }
  });
  const target = await command('Target.createTarget', {url: 'about:blank'});
  const attached = await command('Target.attachToTarget', {targetId: target.targetId, flatten: true});
  targetSession = attached.sessionId;
  await command('Runtime.enable'); await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const address = server.httpServer.address();
  await command('Page.navigate', { url: `http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html` });
  await until(() => visible('COMPLETED-1'), 'single report list');
  assert.equal(await evaluate(`window.smoke.gets.filter(request => !request.params.mode && request.url.endsWith('/unserviceable-reports')).length`), 1, 'one list request, no duplicate saved/workflow requests');
  assert.equal(await evaluate(`window.smoke.gets.some(request => request.url.includes('shared-unserviceable-reports'))`), false);
  await evaluate(`window.smoke.addSubmitted();window.smoke.switchMode('minimal-review')`);
  await until(()=>visible('MINIMAL-REVIEW'),'submitted report for focused review');
  await evaluate(`[...document.querySelectorAll('tr')].find(row=>row.textContent.includes('MINIMAL-REVIEW')).querySelector('button').click()`);
  await until(()=>evaluate(`!!document.querySelector('.report-review-minimal')`),'minimal review workspace');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('dialog [role=tab]')].map(tab=>tab.textContent)`),['Review','History']);
  assert.equal(await evaluate(`document.querySelectorAll('dialog .report-summary').length`),0,'Asset count and cost use the summary line instead of repeated cards');
  assert.equal(await evaluate(`document.querySelectorAll('dialog input[list]').length`),1,'Accountable officer is edited once');
  assert.equal(await evaluate(`document.querySelector('.report-supporting-details.shared-report-document').open`),false,'Supporting report details start collapsed');
  assert.equal(await evaluate(`document.querySelector('.report-assignment-options').open`),false,'Optional scheduling starts collapsed');
  assert.equal(await evaluate(`document.querySelector('.report-assignment-minimal textarea').checkVisibility()`),true,'Required instructions stay visible');
  assert.equal(await evaluate(`document.querySelector('[aria-label="Depreciation for RETURN-11"]').value`),'','Unknown financial amounts remain blank');
  assert.equal(await evaluate(`[...document.querySelectorAll('.report-review-footer button')].find(button=>button.textContent==='Assign Inspection').disabled`),true,'Instructions remain required for assignment');
  for(const width of [1440,390]){
    await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});await delay(100);
    assert.ok(await evaluate(`document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth`),'Minimal review has no dialog overflow');
    assert.ok(await evaluate(`document.querySelector('.report-workspace-footer').getBoundingClientRect().bottom<=innerHeight`),'Review actions stay visible');
    await screenshot('minimal-review-'+width);
  }
  await command('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await fill('[aria-label="Depreciation for RETURN-11"]','60000');
  assert.equal(await evaluate(`[...document.querySelectorAll('.report-review-footer button')].find(button=>button.textContent==='Save Review').disabled`),true,'Amounts above acquisition cost cannot be saved');
  await fill('[aria-label="Depreciation for RETURN-11"]','0');await fill('[aria-label="Impairment for RETURN-11"]','100');
  await fill('.report-review-minimal input[list]','Confirmed Officer');
  await evaluate(`document.querySelector('.report-review-minimal .report-asset-details-button').click()`);
  assert.ok(await evaluate(`[...document.querySelectorAll('.report-expanded-asset .report-fact')].some(fact=>fact.querySelector('dt').textContent==='Depreciation'&&fact.querySelector('dd').textContent==='Awaiting custodian entry')`),'Expanded evidence preserves saved amounts while review edits are unsaved');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].find(button=>button.textContent==='Print / Save PDF').disabled`),true,'Unsaved review changes cannot be printed as saved data');
  await evaluate(`document.querySelector('[data-report-tab=history]').click()`);
  assert.equal(await evaluate(`!![...document.querySelectorAll('.report-review-footer button')].find(button=>button.textContent==='Save Review')`),false,'History does not show current review actions');
  await evaluate(`document.querySelector('[data-report-tab=overview]').click()`);
  assert.equal(await evaluate(`document.querySelector('.report-review-minimal input[list]').value`),'Confirmed Officer','Tabs preserve review edits');
  await evaluate(`window.confirm=()=>false`);await click('Close');assert.ok(await evaluate(`document.querySelector('dialog').open`),'Closing protects unsaved changes');await evaluate(`window.confirm=()=>true`);
  await fill('.report-assignment-minimal textarea','Inspect the reported damage and verify the asset identity.');
  await evaluate(`window.smoke.failAction='review'`);await click('Save Review');
  await until(()=>evaluate(`document.querySelector('dialog .disposal-error')?.textContent.includes('Review temporarily unavailable')`),'failed save keeps review edits');
  assert.equal(await evaluate(`document.querySelector('.report-review-minimal input[list]').value`),'Confirmed Officer');
  await evaluate(`window.smoke.failAction=null`);await click('Save Review');
  await until(()=>evaluate(`!!document.querySelector('.report-review-saved')&&!document.querySelector('dialog .disposal-error')&&document.querySelector('dialog').querySelector('[aria-busy]').getAttribute('aria-busy')==='false'`),'review saved without advancing the report');
  assert.ok(await evaluate(`document.querySelector('dialog > header').textContent.includes('Pending Custodian Review')`));
  assert.equal(await evaluate(`window.smoke.posts.at(-1).review_items[0].depreciation`),0,'Recorded zero survives the saved review');
  assert.equal(await evaluate(`window.smoke.posts.at(-1).review_items[0].impairment`),100);
  assert.equal(await evaluate(`document.querySelector('.report-assignment-minimal textarea').value`),'Inspect the reported damage and verify the asset identity.','Saving review preserves pending assignment instructions');
  await evaluate(`document.querySelector('.report-assignment-options summary').click()`);await fill('.report-assignment-options input[type=date]','2030-01-01');
  await click('Assign Inspection');
  await until(()=>evaluate(`window.smoke.posts.at(-1).action==='accept'&&document.querySelector('dialog > header').textContent.includes('Inspection In Progress')`),'current footer action assigns inspection');
  assert.equal(await evaluate('window.smoke.posts.at(-1).scheduled_date'),'2030-01-01');assert.equal(await evaluate('window.smoke.posts.at(-1).inspector_id'),'5');
  assert.equal(await evaluate('window.smoke.posts.at(-1).review_header.accountable_officer'),'Confirmed Officer');
  await click('Print / Save PDF');assert.ok(await evaluate(`window.smoke.printed.includes('Confirmed Officer')&&window.smoke.printed.includes('100.00')`),'Printing uses the saved review after assignment');
  await click('Close');
  await evaluate(`[...document.querySelectorAll('tr')].find(row=>row.textContent.includes('MINIMAL-REVIEW')).querySelectorAll('button')[1].click()`);
  await until(()=>evaluate(`!!document.querySelector('dialog iframe')`),'print preview remains available from the report list');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('dialog [role=tab]')].map(tab=>tab.textContent)`),['Review','History'],'Print preview does not add another permanent tab');
  await click('Back to Review');await until(()=>evaluate(`!!document.querySelector('dialog .report-next-action')`),'preview returns to the review');
  await click('Close');await evaluate(`window.smoke.switchMode('custodian')`);await until(()=>visible('CLERK-DRAFT'),'return to the canonical list');
  await evaluate(`[...document.querySelectorAll('tr')].find(row => row.textContent.includes('CLERK-DRAFT')).querySelector('button').click()`);
  await until(() => evaluate(`Boolean(document.querySelector('dialog [aria-label="Saved report sections"]'))`), 'other preparer draft is read-only');
  assert.equal(await evaluate(`document.querySelectorAll('dialog .report-preparation').length`), 0, 'custodian cannot edit the clerk draft');
  await click('Close');
  await click('Create report');
  await until(() => visible('Choose source activity and batch'), 'custodian uses unified batch picker');
  assert.ok(await visible('Return inspection'));
  await click('Use batch');
  await until(() => visible('Save draft'), 'return draft follows shared lifecycle');
  assert.ok(await visible('Return inspection'));
  assert.equal(await evaluate(`document.querySelectorAll('dialog [type=checkbox]').length`), 1, 'complete automatic source group stays fixed');
  await evaluate(`document.querySelector('dialog input[list]').id = 'officer-input'`);
  await input('officer-input', 'Accountable Officer');
  const postsBeforeDraft=await evaluate('window.smoke.posts.length');
  await click('Save draft');
  await until(() => evaluate(`window.smoke.posts.length === ${postsBeforeDraft+1}`), 'return draft saved');
  assert.deepEqual(await evaluate('window.smoke.posts.at(-1).items[0]'), { asset_id: 11, source_type: 'disposal_case', source_id: 90 });
  await until(() => visible('Save draft'), 'custodian reopens their saved draft');
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  await click('Submit for review');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'submit'`), 'same workflow submission');
  await until(() => visible('Automatically selected: your only active Inspector.'), 'custodian assigns remaining inspection');
  await evaluate(`document.querySelector('dialog fieldset textarea').id = 'instructions'`);
  await input('instructions', 'Reuse the existing return inspection after checking the source evidence.');
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Confirm Inspection Review').disabled`), 'existing completed assessments require explicit reuse even for an active original inspector');
  await evaluate(`[...document.querySelectorAll('dialog input[type=checkbox]')].find(input => input.parentElement.textContent.includes('Reuse an existing inspection')).click()`);
  await click('Confirm Inspection Review');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'accept'`), 'inspection acceptance');
  assert.equal(await evaluate('window.smoke.posts.at(-1).reuse_existing'), true);
  assert.equal(await evaluate('window.smoke.posts.at(-1).inspector_id'), '5');
  await until(() => visible('Inspection Complete - Custodian Review'), 'existing inspection reviewed');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].find(button=>button.textContent==='Lock Reviewed Report').disabled`),true,'Final locking still requires batch confirmation');
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].find(button=>button.textContent==='Lock Reviewed Report').disabled`),true,'Final locking still requires the officer designation');
  await fill('.report-review-minimal .unserviceable-fields label:nth-of-type(2) input','Office Head');
  assert.equal(await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').checked`),false,'Header changes require confirming the reviewed batch again');
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].find(button=>button.textContent==='Lock Reviewed Report').disabled`),false,'Completed review enables report locking');
  await screenshot('minimal-review-finalization');
  await click('Lock Reviewed Report');await until(()=>evaluate(`window.smoke.posts.at(-1).action==='finalize'&&document.querySelector('dialog > header').textContent.includes('Reviewed report locked')`),'finalization remains the current footer action');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].find(button=>button.textContent==='Create Completed Report').disabled`),true,'Report locking cannot bypass actual disposal requirements');
  await click('Close');
  await click('Create report'); await click('Completed disposal');
  await until(() => visible('Preserve a report of assets whose disposal has already been recorded.'), 'completed source batch');
  assert.ok(await visible('does not authorize a new disposal'));
  await click('Use batch');
  await until(() => visible('Record completed disposal report'), 'completed capture uses same workspace');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].some(button => button.textContent === 'Submit for review')`), false, 'completed evidence does not create a new approval workflow');
  await evaluate(`document.querySelector('dialog .report-preparation input[list]').id = 'archive-officer'`);
  await input('archive-officer', 'Accountable Officer');
  await evaluate(`document.querySelector('[aria-label="Depreciation for DISPOSED-12"]').id = 'archive-depreciation'`);
  await input('archive-depreciation', '0');
  await evaluate(`document.querySelector('dialog .disposal-batch-confirm input').click()`);
  for (const width of [1440, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await delay(100);
    assert.ok(await evaluate(`document.querySelector('dialog').getBoundingClientRect().width <= innerWidth`), 'workspace fits desktop and mobile');
    assert.ok(await evaluate(`document.querySelector('.report-workspace-footer').getBoundingClientRect().bottom <= innerHeight`), 'save action remains visible');
    await screenshot('unified-completed-' + width);
  }
  await click('Record completed disposal report');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'archive_completed'`), 'completed disposal captured');
  assert.equal(await evaluate('window.smoke.posts.at(-1).items[0].source_id'), 91);
  assert.equal(await evaluate('window.smoke.posts.at(-1).items[0].depreciation'), 0, 'recorded zero preserved');
  await until(() => visible('Completed disposal report'), 'completed report opens');
  await click('Print / Save PDF');
  assert.ok(await evaluate(`window.smoke.printed.includes('OR-001') && window.smoke.printed.includes('20,000.00')`), 'print retains actual disposal evidence');
  await click('Close');
  await evaluate(`window.smoke.switchMode('historical')`);
  await until(() => visible('Historical version'), 'exact linked historical version');
  await click('Print / Save PDF');
  assert.ok(await evaluate(`!window.smoke.printed.includes('OR-001') && window.smoke.printed.includes('Version 1')`), 'historical print does not use later disposal values');
  await evaluate(`window.smoke.switchMode('clerk')`);
  await until(() => visible('CLERK-DRAFT'), 'clerk uses same list');
  await evaluate(`[...document.querySelectorAll('tr')].find(row => row.textContent.includes('CLERK-DRAFT')).querySelector('button').click()`);
  await until(() => visible('Save draft'), 'clerk draft remains editable');
  await evaluate(`window.smoke.addRecovery('finalized'); window.smoke.switchMode('recovery-finalized')`);
  await until(() => visible('FINALIZED-CORRECTION'), 'locked report recovery list');
  await evaluate(`[...document.querySelectorAll('tr')].find(row => row.textContent.includes('FINALIZED-CORRECTION')).querySelector('button').click()`);
  await until(() => evaluate(`Boolean(document.querySelector('.report-secondary-actions summary'))`), 'correction controls available');
  await evaluate(`document.querySelector('.report-secondary-actions summary').click()`);
  await until(() => visible('Return for correction'), 'locked report can be corrected before disposal');
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Return for correction').disabled`), 'a correction reason is required');
  await evaluate(`document.querySelector('[aria-label="Reason for correction or closure"]').id = 'correction-reason'`);
  await input('correction-reason', 'Correct the source details before disposal approval.');
  await click('Return for correction');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'return'`), 'explicit correction action');
  await until(() => visible('Save draft'), 'returned own report can be corrected');
  await click('Close');
  await evaluate(`window.smoke.addRecovery('disposed'); window.smoke.switchMode('recovery-disposed')`);
  await until(() => visible('PARTLY-DISPOSED'), 'report with actual disposal');
  await evaluate(`[...document.querySelectorAll('tr')].find(row => row.textContent.includes('PARTLY-DISPOSED')).querySelector('button').click()`);
  await until(() => evaluate(`Boolean(document.querySelector('dialog [aria-label="Saved report sections"]'))`), 'partly disposed report opens');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog button')].some(button => button.textContent === 'Return for correction')`), false, 'live disposal flag protects history even when saved snapshot has no disposal date');
  await click('Close');
  await evaluate(`window.smoke.addRecovery('inactive'); window.smoke.switchMode('recovery-inactive')`);
  await until(() => visible('INACTIVE-ORIGINAL'), 'inactive original inspector report');
  await evaluate(`[...document.querySelectorAll('tr')].find(row => row.textContent.includes('INACTIVE-ORIGINAL')).querySelector('button').click()`);
  await until(() => visible('inactive; completed assessment only'), 'report-scoped original inspector offered');
  await evaluate(`document.querySelector('dialog fieldset select').id = 'inactive-inspector'`);
  await input('inactive-inspector', '5');
  await evaluate(`document.querySelector('dialog fieldset textarea').id = 'wrong-inspector-instructions'`);
  await input('wrong-inspector-instructions', 'Check the existing assessment.');
  await evaluate(`[...document.querySelectorAll('dialog input[type=checkbox]')].find(input => input.parentElement.textContent.includes('Reuse an existing inspection')).click()`);
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Confirm Inspection Review').disabled`), 'a different active inspector cannot reuse the original assessment');
  await input('inactive-inspector', '9');
  await evaluate(`document.querySelector('dialog fieldset textarea').id = 'inactive-instructions'`);
  await input('inactive-instructions', 'Reuse the original completed assessment.');
  assert.ok(await evaluate(`[...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Confirm Inspection Review').disabled`), 'inactive selection cannot create a new assignment');
  await evaluate(`[...document.querySelectorAll('dialog input[type=checkbox]')].find(input => input.parentElement.textContent.includes('Reuse an existing inspection')).click()`);
  assert.ok(await evaluate(`![...document.querySelectorAll('dialog button')].find(button => button.textContent === 'Confirm Inspection Review').disabled`), 'explicit original assessment reuse is available');
  await click('Confirm Inspection Review');
  await until(() => evaluate(`window.smoke.posts.at(-1).action === 'accept' && window.smoke.posts.at(-1).inspector_id === '9'`), 'inactive original reused');
  assert.equal(await evaluate('window.smoke.posts.at(-1).reuse_existing'), true);
  assert.ok(await evaluate(`window.smoke.gets.some(request => request.params.mode === 'inspectors' && Number(request.params.report_id) > 0)`), 'inactive options come from report-scoped lookup');
  assert.deepEqual(runtimeErrors, []);
  console.log('Passed: compact Review/History workspace, one officer editor and asset table, collapsed supporting details and scheduling, fixed desktop/mobile footer, saved asset evidence during edits, financial validation/zero preservation, save error recovery, unsaved-change protection, review save/assignment/finalization, print preview and historical PDF, canonical report list, draft ownership, source reuse, completed-disposal capture, correction protection, and inactive original inspector reuse.');
  if (screenshots) console.log('Screenshots: ' + screenshots);

} finally {
  if (browser && browser.exitCode === null) {
    const exited = new Promise(resolve => browser.once('exit', resolve));
    targetSession = undefined;
    await command('Browser.close').catch(() => undefined);
    browser.stdio[3].destroy();
    browser.stdio[4].destroy();
    if (browser.exitCode === null) browser.kill();
    await Promise.race([exited, delay(3000)]);
  }
  await server?.close();
  for (const [directory, parent] of [[fixture, root], [profile, tmpdir()]]) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(parent));
    await rm(directory, { recursive:true, force:true, maxRetries:10, retryDelay:200 });
  }
}


