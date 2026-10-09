// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/enduser-lifecycle-browser-smoke.mjs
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
const fixture = await mkdtemp(path.join(root, '.enduser-lifecycle-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-enduser-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-lifecycle-layout-')) : null;
async function screenshot(name) {
  if (!screenshots) return;
  await new Promise(resolve => setTimeout(resolve, 300)); // Let sidebar transitions finish before capturing.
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
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import '/src/index.css';
import '/src/App.css';
import EndUserDashboard from '/src/EndUserDashboard.jsx';
const scenario = new URLSearchParams(location.search).get('scenario');
const asset = {asset_id:1, issuance_id:1, asset_name:'Laptop', property_number:'BISU-2026-4', description:'Laptop for administrative office operations.', asset_value:50000, classification_name:'ICT Equipment', fund_source:'GF', unit_of_measure:'unit', supplier_name:'Campus supplier', date_acquired:'2026-02-24', useful_life_years:5, status_id:2, asset_status_id:2, asset_status_label:'Issued', current_condition_id:1, current_condition_label:'New', risk_level:'normal', triggered_rules_json:'[]', recommendation:'Continue routine monitoring and preventive maintenance.', maintenance_count_12m:0, last_physical_count_date:null, effective_last_count_date:'2026-02-24'};
if (scenario === 'missing') asset.date_acquired = null;
if (scenario === 'critical') Object.assign(asset, {risk_level:'critical_condition',current_condition_id:4,current_condition_label:'Poor',triggered_rules_json:'["Poor condition","Frequent repairs (3+ in 12 months)"]',recommendation:'Prioritize technical inspection and review repair or replacement options with authorized personnel.'});
const assets = scenario === 'empty' ? [] : scenario === 'many' ? [asset,
  {...asset, asset_id:2, issuance_id:2, asset_name:'Returned asset', status_id:3, risk_level:'replacement_due'},
  {...asset, asset_id:3, issuance_id:3, asset_name:'Needs inspection', risk_level:'critical_condition', triggered_rules_json:'["Poor condition"]'},
  {...asset, asset_id:4, issuance_id:4, asset_name:'Missing date', date_acquired:null},
  {...asset, asset_id:5, issuance_id:5, asset_name:'Verification needed', triggered_rules_json:'["Physical count verification overdue"]'},
] : [asset];
axios.defaults.adapter = async config => {
  if (scenario === 'failure') throw Error('Synthetic load failure');
  return {data:config.url.includes('/issuance') ? assets : {maintenance_logs:[],end_users:[],transfer_requests:[]},status:200,statusText:'OK',headers:{},config};
};
createRoot(document.getElementById('root')).render(<EndUserDashboard userInfo={{user_id:2,end_user_id:2,first_name:'Maria',last_name:'Clara',user_type:'End User'}} />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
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

  async function openAsset() {
    await until(() => visible('Assets Under Accountability'), 'dashboard loaded');
    await click('My Assets');
    await until(() => visible('View details'), 'assets loaded');
    await click('View details');
    await until(() => evaluate(`!!document.querySelector('dialog:modal')`), 'asset modal opened');
  }
  await until(() => evaluate(`document.querySelectorAll('.enduser-lifecycle-item').length === 1`), 'dashboard lifecycle loaded');
  assert.ok(await visible('Asset lifecycle overview'));
  assert.equal(await evaluate(`document.querySelector('.enduser-brand-text h3').textContent`), 'Bohol Island State University');
  assert.equal(await evaluate(`document.querySelector('.page-account-profile-copy strong').textContent`), 'Maria Clara');
  assert.ok(await evaluate(`document.querySelector('.enduser-sidebar').getBoundingClientRect().height >= innerHeight - 1`), 'sidebar fills the screen without a header gap');
  await evaluate(`document.querySelector('[aria-label="Collapse sidebar"]').click()`);
  await until(() => evaluate(`document.querySelector('.enduser-sidebar').classList.contains('collapsed')`), 'desktop sidebar collapses');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.enduser-brand-text')).display`), 'none');
  assert.ok(await evaluate(`document.querySelector('.enduser-school-logo').getBoundingClientRect().width > 0`));
  await evaluate(`document.querySelector('[aria-label="Expand sidebar"]').click()`);
  await evaluate(`document.querySelector('.page-account-profile').click()`);
  await until(() => evaluate(`!document.querySelector('.enduser-overview-welcome')`), 'dashboard profile opens settings');
  await click('Dashboard');
  await until(() => evaluate(`!!document.querySelector('.enduser-lifecycle-view')`), 'return to dashboard');
  await screenshot('dashboard-lifecycle-desktop');
  assert.ok(await evaluate(`document.querySelector('.enduser-sidebar').getBoundingClientRect().width >= 280`), 'expanded desktop sidebar has room for school branding');
  await evaluate(`document.querySelector('.enduser-lifecycle-view').click()`);
  await until(() => evaluate(`!!document.querySelector('dialog:modal')`), 'dashboard opens asset details');
  assert.equal(await evaluate(`document.querySelector('#enduser-asset-details-title').textContent`), 'Laptop');
  await evaluate(`document.querySelector('[aria-label="Close asset details"]').click()`);
  await until(() => evaluate(`document.activeElement?.matches('.enduser-asset-view-button')`), 'focus returns to the asset row');
  await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.includes('Returned (')).click()`);
  await evaluate(`(() => { const element = document.querySelector('[placeholder="Search assets..."]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, 'no match'); element.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await click('Dashboard');
  await until(() => evaluate(`!!document.querySelector('.enduser-lifecycle-view')`), 'dashboard after returned tab');
  await evaluate(`document.querySelector('.enduser-lifecycle-view').click()`);
  await until(() => evaluate(`!!document.querySelector('dialog:modal')`), 'dashboard resets returned tab and search when opening details');
  assert.ok(await visible('Recorded condition'));
  assert.ok(await visible('Estimated service life'));
  assert.ok(await visible('Lifecycle assessment'));
  assert.equal(await visible('Risk-Adjusted Useful Life'), false);
  assert.equal(await evaluate(`document.querySelectorAll('dialog [role="progressbar"]').length`), 1);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('dialog .condition-meter-track > span')).backgroundImage`), 'none');
  assert.equal(await evaluate(`document.querySelector('dialog .asset-condition-history > div:last-child dd').textContent`), 'Not recorded');
  assert.equal(await evaluate(`document.querySelectorAll('dialog .enduser-condition-pill').length`), 1);
  await screenshot('enduser-lifecycle-desktop');
  await command('Emulation.setDeviceMetricsOverride', { width:390, height:844, deviceScaleFactor:1, mobile:true });
  assert.ok(await evaluate(`(() => { const modal = document.querySelector('dialog'); return modal.scrollWidth <= modal.clientWidth + 1; })()`), 'no horizontal overflow on mobile');
  await evaluate(`document.querySelector('.asset-service-life').scrollIntoView({block:'start'})`);
  await screenshot('enduser-lifecycle-mobile');
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?scenario=missing`});
  await openAsset();
  assert.ok(await visible('acquisition date needed.'));
  assert.ok(await visible('Needs validation'));
  assert.equal(await evaluate(`document.querySelectorAll('dialog [role="progressbar"]').length`), 0);
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?scenario=critical`});
  await openAsset();
  assert.ok(await visible('Critical'));
  assert.ok(await visible('Frequent repairs (3+ in 12 months)'));
  assert.ok(await visible('Prioritize technical inspection'));
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?scenario=many`});
  await until(() => evaluate(`document.querySelectorAll('.enduser-lifecycle-item').length === 3`), 'limited dashboard preview');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.enduser-lifecycle-item h4')].map(el => el.textContent)`), ['Needs inspection', 'Missing date', 'Verification needed']);
  assert.equal(await evaluate(`document.querySelectorAll('.enduser-lifecycle-item [role="progressbar"]').length`), 2);
  assert.ok(await visible('View all assets (4)'));
  assert.ok(await evaluate(`(() => {const panel = document.querySelector('.enduser-lifecycle-overview'); return panel.scrollWidth <= panel.clientWidth + 1;})()`), 'dashboard lifecycle has no mobile horizontal overflow');
  await evaluate(`document.querySelector('.enduser-lifecycle-overview').scrollIntoView({block:'start'})`);
  await screenshot('dashboard-lifecycle-mobile');
  await click('View all assets (4)');
  await until(() => visible('Verification needed'), 'view all active assets');
  assert.ok(await evaluate(`!!document.querySelector('.enduser-assets-page')`));
  for (const [scenario, message] of [['empty', 'No assets are currently assigned to you.'], ['failure', 'Asset lifecycle information could not be loaded.']]) {
    await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?scenario=${scenario}`});
    await until(() => visible(message), scenario + ' dashboard state');
    assert.equal(await evaluate(`document.querySelectorAll('.enduser-lifecycle-item').length`), 0);
  }
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html`});
  await until(() => evaluate(`!!document.querySelector('.enduser-lifecycle-view')`), 'mobile dashboard ready');
  assert.ok(await evaluate(`document.querySelector('.enduser-sidebar').inert`), 'closed mobile menu cannot receive focus');
  assert.ok(await evaluate(`document.querySelector('.content-area').getBoundingClientRect().width >= innerWidth - 1`), 'mobile content uses full width');
  await screenshot('enduser-shell-mobile');
  await evaluate(`document.querySelector('[aria-label="Open menu"]').click()`);
  await until(() => evaluate(`document.querySelector('.enduser-sidebar').classList.contains('mobile-open')`), 'mobile menu opens');
  await until(() => evaluate(`document.activeElement.getAttribute('aria-label') === 'Close menu'`), 'focus moves into the mobile menu');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.enduser-brand-text')).display`), 'block');
  await screenshot('enduser-mobile-navigation');
  await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(() => evaluate(`document.querySelector('.enduser-sidebar').inert`), 'Escape closes menu');
  assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`), 'Open menu');
  await evaluate(`document.querySelector('[aria-label="Open menu"]').click()`);
  await evaluate(`document.querySelector('.enduser-sidebar [title="Notifications"]').click()`);
  await until(() => evaluate(`document.querySelector('.enduser-sidebar').inert`), 'navigation closes drawer');
  assert.ok(await evaluate(`!document.querySelector('.enduser-overview-welcome')`), 'notifications opens from mobile menu');
  assert.deepEqual(runtimeErrors, []);
  console.log('End-user browser checks passed: lifecycle dashboard priority and three-asset limit, returned assets excluded, direct detail navigation and focus, missing data and error states, neutral age bars, desktop/mobile layouts.');
  if (screenshots) console.log('Screenshots: ' + screenshots);
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
    console.error(await evaluate(`(() => { const nav=document.querySelector('.enduser-sidebar'); const button=nav?.querySelector('button'); const before=document.activeElement?.outerHTML?.slice(0,200); button?.focus(); return {before,after:document.activeElement?.outerHTML?.slice(0,200),inert:nav?.inert,display:button && getComputedStyle(button).display,visibility:button && getComputedStyle(button).visibility,rect:button?.getBoundingClientRect().toJSON()}; })()`));
    console.error(await evaluate(`document.querySelector('dialog')?.innerText || document.body.innerText`));
    console.error(runtimeErrors);
  }
  throw error;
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
