// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/maintenance-browser-smoke.mjs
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
const fixture = await mkdtemp(path.join(root, '.maintenance-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-maintenance-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-maintenance-layout-')) : null;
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
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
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
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import TechnicianDashboard from '/src/TechnicianDashboard.jsx';
import Maintenance from '/src/Maintenance.jsx';
import '/src/App.css';
window.smoke = { posts: [], failSave: false };
const now = new Date();
const today = now.getFullYear() + '-' + String(now.getMonth()+1).padStart(2,'0') + '-' + String(now.getDate()).padStart(2,'0');
const logs = [
  { maintenance_log_id: 1, asset_id: 11, asset_name: 'Printer', property_number: 'PR-1', maintenance_type: 'repair', maintenance_status: 'ongoing', maintenance_date: '2026-01-01', created_at: '2026-01-01', fault_type: 'Power supply fault', technician_name: 'Ana' },
  { maintenance_log_id: 2, asset_id: 12, asset_name: 'Laptop for College of Business and Management Faculty Workspace', property_number: 'PR-2', maintenance_type: 'checkup', maintenance_status: 'resolved', maintenance_date: '2026-01-01', resolved_at: today, resulting_condition_label: 'Good', work_done: 'Checked battery.' },
  { maintenance_log_id: 3, asset_id: 13, asset_name: 'Desktop', property_number: 'PR-3', maintenance_type: 'repair', maintenance_status: 'beyond_repair', maintenance_date: '2020-01-01', resolved_at: '2020-01-02', resulting_condition_label: 'Unserviceable', work_done: 'Assessed damage.' }
];
window.smoke.logs = logs;
axios.defaults.adapter = async config => {
  if (config.method === 'post') {
    const body = JSON.parse(config.data);
    window.smoke.posts.push(body);
    await new Promise(resolve => setTimeout(resolve, 250));
    if (window.smoke.failSave) { const error = new Error('Test network failure'); error.response = {status:503,data:{message:'Unable to save. Please retry.'}}; throw error; }
    const target = logs.find(log => log.maintenance_log_id === body.maintenance_log_id);
    Object.assign(target, body, { resolved_at: body.date_resolved });
    return { data:{message:'Maintenance outcome saved.'},status:200,statusText:'OK',headers:{},config };
  }
  return { data:{maintenance_logs:logs.map(log => ({...log})),conditions:[{condition_rate_id:2,condition_label:'Good'},{condition_rate_id:5,condition_label:'Unserviceable'}], maintenance_assets:[{asset_id:11, asset_name:'Printer', property_number:'PR-1', location_name:'Faculty office'}],maintenance_technicians:[]},status:200,statusText:'OK',headers:{},config };
};
function Harness() {
  const [page, setPage] = useState('dashboard');
  const [target, setTarget] = useState({key:0});
  return page === 'dashboard' ? <TechnicianDashboard userInfo={{first_name:'Ana',user_type:'Technician'}} onNavigate={(destination, options) => { setTarget({...options,key:target.key+1}); setPage(destination); }} /> : <Maintenance userType="Technician" initialTab={page === 'maintenanceHistory' ? 'history' : 'work'} initialWorkTarget={target} onWorkTargetHandled={() => setTarget(current => ({...current, maintenanceLogId:null}))} onTabChange={tab => setPage(tab === 'history' ? 'maintenanceHistory' : 'maintenanceWork')} />;
}
createRoot(document.getElementById('root')).render(<Harness />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 4189, strictPort: true }, logLevel: 'error' });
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
  await until(() => visible('Review job'), 'dashboard');
  assert.equal(await evaluate(`document.querySelector('.tech-kpi-grid button strong').textContent`), '1');
  assert.equal(await evaluate(`document.querySelectorAll('.tech-next-job').length`), 1);
  for (const width of [1280, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:900, deviceScaleFactor:1, mobile:width < 600 });
    await delay(100);
    assert.ok(await evaluate(`document.querySelector('.tech-work-list button > span').getBoundingClientRect().width > 200`), 'outcome text must use available card width');
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'dashboard must fit the viewport');
    assert.ok(await evaluate(`document.querySelector('.tech-work-list strong').scrollWidth <= document.querySelector('.tech-work-list strong').clientWidth + 1`), 'long outcome names wrap');
    assert.ok(await evaluate(`document.querySelector('.tech-next-job .btn').getBoundingClientRect().width < document.querySelector('.tech-next-job').clientWidth * .8`), 'review button remains compact');
    await screenshot(`dashboard-${width}`);
  }
  await command('Emulation.setDeviceMetricsOverride', { width:1280, height:900, deviceScaleFactor:1, mobile:false });
  // The monthly summary belongs in History, while today's scope belongs in Work.
  await evaluate(`document.querySelectorAll('.tech-kpi-grid button')[4].click()`);
  await until(() => visible('Maintenance history'), 'monthly history navigation');
  await until(() => evaluate(`document.getElementById('technician-history-period')?.value === 'this_month'`), 'monthly history filter');
  await until(() => visible('1 completed job matching your filters'), 'only this month is shown');
  await input('technician-history-period', 'all');
  await until(() => visible('2 completed jobs'), 'all history includes earlier outcomes');
  await input('technician-history-type', 'repair');
  await until(() => visible('1 completed job matching your filters'), 'history type filter');
  await input('technician-history-outcome', 'resolved');
  await until(() => visible('0 completed jobs matching your filters'), 'combined history filters');
  await click('Reset filters');
  await until(() => visible('2 completed jobs'), 'reset history filters');
  assert.ok(await visible('Checked battery.'), 'history shows work performed');
  for (const width of [1280, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:900, deviceScaleFactor:1, mobile:width < 600 });
    await delay(100);
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'history must fit the viewport');
    await screenshot(`history-${width}`);
  }
  await command('Emulation.setDeviceMetricsOverride', { width:1280, height:900, deviceScaleFactor:1, mobile:false });
  assert.equal(await evaluate(`document.querySelectorAll('.maint-tech-stage-tabs').length`), 0);
  await command('Page.reload');
  await until(() => visible('Review job'), 'dashboard reload');
  await evaluate(`document.querySelectorAll('.tech-kpi-grid button')[1].click()`);
  await until(() => evaluate(`document.getElementById('technician-urgency')?.value === 'due_today'`), 'scheduled today drilldown');
  await until(() => visible('0 active jobs matching your filters'), 'today filter result');
  assert.equal(await evaluate(`document.querySelectorAll('.maint-tech-stage-tabs').length`), 0);
  assert.equal(await evaluate(`document.querySelectorAll('#technician-status option').length`), 4);
  assert.equal(await evaluate(`document.querySelectorAll('.maint-tech-kpi-grid').length`), 0);
  await click('Reset filters');
  await until(() => visible('1 active job'), 'reset filters');
  assert.equal(await visible('Reset filters'), false, 'reset is hidden when no filters are applied');
  await input('technician-job-search', 'missing asset');
  await until(() => visible('0 active jobs matching your filters'), 'search');
  assert.ok(await evaluate(`(() => { const summary = document.querySelector('.maint-queue-summary'); return summary.querySelector('button').getBoundingClientRect().left - summary.querySelector('p').getBoundingClientRect().right < 30; })()`), 'reset stays next to the result count');
  await click('Reset filters');
  await until(() => evaluate(`Boolean(document.querySelector('[aria-label="Complete work: Printer"]'))`), 'reset search');
  await input('technician-status', 'requested');
  await until(() => visible('0 active jobs matching your filters'), 'status filter');
  await input('technician-urgency', 'overdue');
  await until(() => visible('0 active jobs matching your filters'), 'urgency combines with requested status');
  await input('technician-status', 'ongoing');
  await until(() => visible('1 active job matching your filters'), 'overdue filter');
  await click('Reset filters');
  for (const width of [1920, 1280, 390]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height:900, deviceScaleFactor:1, mobile:width < 600 });
    await delay(100);
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`), 'work must fit the viewport');
    assert.ok(await evaluate(`document.querySelector('.maint-technician-queue').getBoundingClientRect().width >= innerWidth - 32`), 'work content uses the full available width');
    assert.ok(await evaluate(`document.querySelector('.maint-job-list').getBoundingClientRect().top - document.querySelector('.maint-queue-controls').getBoundingClientRect().bottom <= 80`), 'toolbar and jobs stay close together');
    if (width === 1280) {
      assert.ok(await evaluate(`document.querySelector('.maint-job-row').getBoundingClientRect().width >= document.querySelector('.maint-job-list').clientWidth * .95`), 'single job uses desktop width');
      assert.ok(await evaluate(`document.querySelector('.maint-job-row').getBoundingClientRect().height < 200`), 'desktop rows remain compact');
    }
    await screenshot(`work-${width}`);
  }
  await command('Emulation.setDeviceMetricsOverride', { width:1280, height:900, deviceScaleFactor:1, mobile:false });
  await evaluate(`document.querySelector('[aria-label="Complete work: Printer"]').click()`);
  await until(() => evaluate(`Boolean(document.querySelector('dialog[open]'))`), 'queue update action opens completion');
  assert.equal(await evaluate('window.smoke.posts.length'), 0, 'opening update does not change records');
  await command('Page.reload');
  await until(() => visible('Review job'), 'dashboard for selected record');
  await click('Review job');
  await until(() => visible('Complete work'), 'selected job details');
  await evaluate(`[...document.querySelectorAll('.maint-detail-modal button')].find(button => button.textContent.trim() === 'Complete work').click()`);
  await until(() => evaluate(`Boolean(document.querySelector('dialog[open]'))`), 'completion dialog');
  assert.ok(await visible('Printer · PR-1'));
  await click('Review outcome');
  await until(() => visible('Please correct the highlighted fields.'), 'required field validation');
  assert.equal(await evaluate('window.smoke.posts.length'), 0);
  await input('completion-resulting_condition_rate_id', '2');
  await input('completion-work_done', 'Replaced power supply and tested printing.');
  await click('Review outcome');
  await until(() => visible('Submit outcome'), 'review step');
  assert.equal(await evaluate('window.smoke.posts.length'), 0);
  await evaluate('window.smoke.failSave = true');
  await click('Submit outcome');
  await until(() => visible('Unable to save. Please retry.'), 'failed save');
  assert.equal(await evaluate(`document.getElementById('completion-work_done').value`), 'Replaced power supply and tested printing.');
  await command('Emulation.setDeviceMetricsOverride', { width:390, height:720, deviceScaleFactor:1, mobile:true });
  await delay(100);
  assert.ok(await evaluate(`document.querySelector('dialog').getBoundingClientRect().width <= 390`));
  assert.ok(await evaluate(`document.querySelector('.completion-body').scrollWidth <= document.querySelector('.completion-body').clientWidth + 1`));
  await evaluate('window.smoke.failSave = false');
  await click('Review outcome');
  await until(() => visible('Submit outcome'), 'review after retry');
  await evaluate(`document.querySelector('dialog form').requestSubmit(); document.querySelector('dialog form').requestSubmit();`);
  await until(() => evaluate(`!document.querySelector('dialog[open]') && document.body.innerText.includes('Maintenance history')`), 'saved history');
  assert.equal(await evaluate('window.smoke.posts.length'), 2, 'one failed request plus one successful request; no duplicate submit');
  assert.equal(await evaluate(`window.smoke.posts[1].resulting_condition_rate_id`), '2');
  await command('Page.reload');
  await until(() => visible('Review job'), 'fresh dashboard for job actions');
  await click('Review job');
  await until(() => visible('Complete work'), 'job preview');
  await click('Back');
  if (await visible('Reset filters')) await click('Reset filters');
  await evaluate(`window.smoke.logs.push(
    { maintenance_log_id:4, asset_id:14, asset_name:'Requested monitor', property_number:'PR-4', maintenance_status:'requested', maintenance_type:'repair' },
    { maintenance_log_id:5, asset_id:15, asset_name:'Scheduled monitor', property_number:'PR-5', maintenance_status:'scheduled', maintenance_type:'checkup', maintenance_date:'2099-01-01' }
  )`);
  await click('Refresh');
  await until(() => visible('3 active jobs'), 'additional action fixtures');
  assert.equal(await evaluate(`document.querySelector('.maint-job-row h5').textContent`), 'Printer', 'overdue job remains first');
  await evaluate(`document.querySelector('[aria-label="Schedule: Requested monitor"]').click()`);
  await until(() => visible('Additional Notes (Remarks)'), 'schedule action opens existing form');
  assert.equal(await evaluate('window.smoke.posts.length'), 0);
  await click('Cancel');
  await evaluate(`document.querySelector('[aria-label="Start work: Scheduled monitor"]').click(); document.querySelector('[aria-label="Start work: Scheduled monitor"]').click();`);
  await until(() => evaluate(`Boolean(document.querySelector('[aria-label="Complete work: Scheduled monitor"]'))`), 'start action changes scheduled job to ongoing');
  assert.equal(await evaluate('window.smoke.posts.length'), 1, 'start action prevents duplicate submission');
  assert.equal(await evaluate('window.smoke.posts[0].maintenance_log_id'), 5);
  assert.equal(await evaluate('window.smoke.posts[0].action'), 'update_maintenance_status');
  assert.deepEqual(runtimeErrors, []);
  console.log('Browser smoke passed: desktop/mobile dashboard and Work layout, long outcome names, summary drilldowns, filters, search, selected job navigation, validation, review, failure retention, duplicate submission prevention, and history refresh.');
  if (screenshots) console.log(`Screenshots: ${screenshots}`);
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
