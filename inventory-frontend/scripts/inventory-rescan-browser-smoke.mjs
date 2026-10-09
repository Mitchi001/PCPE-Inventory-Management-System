// Real Chromium UI with mocked APIs; never writes to the inventory database.
// Run: node scripts/inventory-rescan-browser-smoke.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const browserPath = process.env.CHROMIUM_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(browserPath, 'A local Chromium installation is required.');
const root = process.cwd();
const fixture = await mkdtemp(path.join(root, '.rescan-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-rescan-browser-'));
let server, browser, socket;
let sequence = 0;
const pending = new Map();
const errors = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt++) { if (await check()) return; await delay(100); }
  throw Error('Timed out: ' + label);
}
function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(Error('Timed out: ' + method)); }, 15000);
    pending.set(id, { resolve: result => { clearTimeout(timeout); resolve(result); }, reject: error => { clearTimeout(timeout); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
const click = label => evaluate(`(() => { const button = [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === ${JSON.stringify(label)}); if (!button || button.disabled) throw Error('Missing/enabled button: ' + ${JSON.stringify(label)}); button.focus(); button.click(); })()`);
const input = (label, value) => evaluate(`(() => { const label = [...document.querySelectorAll('dialog label')].find(l => l.textContent.startsWith(${JSON.stringify(label)})); const element = label?.querySelector('input,select,textarea'); if (!element) throw Error('Missing field'); const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, ${JSON.stringify(value)}); element.dispatchEvent(new Event('input',{bubbles:true})); element.dispatchEvent(new Event('change',{bubbles:true})); })()`);
const visible = text => evaluate(`document.querySelector('dialog')?.innerText.includes(${JSON.stringify(text)}) || false`);

try {
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import '/src/index.css';
import ClerkInventoryScannedAssets from '/src/ClerkInventoryScannedAssets.jsx';
import InventoryRescanReviewQueue from '/src/InventoryRescanReviewQueue.jsx';
const scenario = new URLSearchParams(location.search).get('scenario');
const session = {inventory_count_session_id:1,inventory_year:2026,session_name:'Annual Inventory',scope_type:'all',status_id:scenario === 'closed' ? 14 : 13};
const helper = {...session,inventory_count_session_id:2,parent_inventory_session_id:1,scope_type:'office',session_name:'Office Session'};
const asset = {asset_id:96,property_number:'PCPE-96',qr_code_string:'QR-96',asset_name:'Laptop',scan_count:1};
const record = {...asset,inventory_count_id:1,inventory_count_session_id:1,observed_condition_rate_id:4,observed_condition_label:'Poor',scanned_location_text:'Room A',scanned_location_name:'Room A',remarks:'Original',is_duplicate:0,is_condition_match:0,is_location_match:0,scanned_at:'2026-09-29 10:00:00'};
const conditions = [{condition_rate_id:2,condition_label:'Good'},{condition_rate_id:4,condition_label:'Poor'}];
let history = scenario === 'review' ? [{rescan_id:1,status:'pending',submitted_by_name:'Test Clerk',created_at:'2026-09-30 10:00:00',reason:'Wrong condition',previous_observation:{...record},corrected_observation:{...record,observed_condition_rate_id:2,scanned_location_text:'Room B'}}] : [];
window.posts = [];
axios.defaults.adapter = async config => {
 const url = new URL(config.url, location.origin);
 let data;
 if (config.method === 'post') {
   if (!url.pathname.endsWith('/inventory-rescans')) throw Error('Unexpected write');
   const payload = JSON.parse(config.data); window.posts.push(payload);
   if (payload.action === 'review') { history[0].status = payload.decision; data = {message:'Correction approved.'}; }
   else {
     const pending = scenario === 'verified';
     const corrected = {...record,observed_condition_rate_id:payload.observed_condition_rate_id,scanned_location_text:payload.scanned_location,remarks:payload.remarks};
     history = [{rescan_id:1,status:pending?'pending':'applied',created_at:'2026-09-30 10:00:00',reason:payload.reason,submitted_by_name:'Test Clerk',previous_observation:{...record},corrected_observation:corrected}];
     if (!pending) Object.assign(record, corrected);
     data = {message:pending?'Correction submitted for reviewer approval.':'Corrected observation saved.'};
   }
 } else if (url.pathname.endsWith('/inventory-rescans')) {
   data = config.params?.view === 'review' && !config.params.inventory_count_id ? {records:history.filter(h=>h.status==='pending').map(h=>({...h,inventory_count_id:1,property_number:'PCPE-96',session_name:'Annual Inventory'}))}
    : {record,asset,conditions,session,version:'a'.repeat(64),history,expected_location:'Room B',requires_review:scenario==='verified',can_submit:scenario!=='closed'&&!history.some(h=>h.status==='pending'),can_review:true,unavailable_reason:scenario==='closed'?'Continue inventory or reopen the completed count before rescanning.':''};
 } else if(url.pathname.endsWith('/inventory-sessions')) data={sessions:[session,helper],current_session:session,inventory_year:2026};
 else if(url.pathname.endsWith('/physical-verifications')) data={records:[asset],conditions,session,schema_ready:true};
 else if(url.pathname.endsWith('/inventory-counts')) data={records:[record],version:{total_scans:1,latest_scan_id:1}};
 else throw Error('Unexpected API: '+url.pathname);
 return {data,status:200,statusText:'OK',headers:{},config};
};
createRoot(document.getElementById('root')).render(scenario==='review'?<InventoryRescanReviewQueue isActive />:<ClerkInventoryScannedAssets userInfo={{user_id:7,user_type:'Clerk Inventory'}} />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 5198, strictPort: true }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'browser startup');
  const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    const promise = pending.get(message.id);
    if (promise) { pending.delete(message.id); if (message.error) promise.reject(Error(message.error.message)); else promise.resolve(message.result); }
  });
  await command('Runtime.enable');
  await command('Page.enable');
  const origin = `http://127.0.0.1:${server.httpServer.address().port}/${path.basename(fixture)}/index.html`;
  const open = async scenario => {
    await command('Page.navigate', { url: origin + '?scenario=' + scenario });
    await until(() => evaluate(`!![...document.querySelectorAll('button')].find(b=>b.checkVisibility()&&b.textContent.trim()==='${scenario === 'review' ? 'Review correction' : 'Rescan'}')`), 'rescan button');
  };
  await command('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await open('normal');
  await click('Rescan'); await until(() => visible('Current observation'), 'dialog');
  await input('QR code', 'WRONG'); await click('Check asset'); await until(() => visible('not the selected asset'), 'wrong QR feedback');
  assert.equal(await evaluate('window.posts.length'), 0);
  await input('QR code', 'QR-96'); await click('Check asset');
  await until(() => visible('Same asset confirmed.'), 'asset identity');
  await input('Observed condition', '2'); await input('Observed location', 'Room B'); await input('Correction reason', 'Original observation was incorrect');
  await click('Save corrected observation'); await until(() => visible('Corrected observation saved.'), 'save');
  assert.equal(await evaluate('window.posts.length'), 1);
  assert.equal(await evaluate('window.posts[0].inventory_count_id'), 1);
  assert.equal(await evaluate('window.posts[0].observed_condition_rate_id'), 2);
  await click('Done'); await click('Scan Log'); await click('Rescan');
  await until(() => visible('Previous and corrected observations'), 'history from scan log');
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await until(() => evaluate('!document.querySelector("dialog")'), 'Escape closes');
  assert.equal(await evaluate('document.activeElement.textContent.trim()'), 'Rescan');
  await click('Session Scans'); await until(() => evaluate(`!!document.querySelector('#scans-panel-sessionScans .btn-mini')`), 'session scan rows');
  await click('Rescan'); await until(() => visible('Current observation'), 'session rescan'); await click('Close');
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await open('verified'); await click('Rescan'); await until(() => visible('require reviewer approval'), 'review warning');
  await input('QR code', 'PCPE-96'); await click('Check asset'); await input('Observed condition', '2'); await input('Correction reason', 'Wrong condition selected');
  assert.ok(await evaluate('document.querySelector("dialog").getBoundingClientRect().right <= innerWidth && document.querySelector("dialog").getBoundingClientRect().left >= 0'), 'mobile dialog fits');
  await click('Submit corrected observation for review'); await until(() => visible('Correction submitted for reviewer approval.'), 'pending save');
  await open('closed'); await click('Rescan'); await until(() => visible('reopen the completed count'), 'closed session');
  assert.equal(await evaluate('document.querySelectorAll("dialog form").length'), 0);
  await open('review'); await click('Review correction'); await until(() => visible('Proposed correction'), 'review comparison');
  await input('Review remarks', 'Checked against physical evidence'); await click('Save review decision'); await until(() => visible('Correction approved.'), 'review saves');
  assert.equal(await evaluate('window.posts[0].decision'), 'approved');
  assert.deepEqual(errors, []);
  console.log('Passed: all three Rescan entry points, identity check, correction payload, history, keyboard focus, mobile layout, closed-session guard, and reviewer approval.');
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) console.error(await evaluate('document.querySelector("dialog")?.innerText || document.body.innerText'), errors);
  throw error;
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) { const exited = new Promise(resolve => browser.once('exit', resolve)); browser.kill(); await Promise.race([exited, delay(3000)]); }
  await server?.close();
  for (const [directory, parent] of [[fixture, root], [profile, tmpdir()]]) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(parent));
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
