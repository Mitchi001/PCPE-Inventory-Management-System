// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/discrepancy-browser-smoke.mjs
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
const fixture = await mkdtemp(path.join(root, '.discrepancy-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-discrepancy-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-discrepancy-layout-')) : null;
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
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./main.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'main.jsx'), `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import '../src/index.css';
import DiscrepancyDetailsModal from '../src/DiscrepancyDetailsModal.jsx';
import '../src/App.css';
const sample = {asset_id:54,asset_name:'Bookshelf',property_number:'SMP-ASSET-O02-4',is_location_match:1,is_condition_match:0,is_duplicate:0,recorded_condition_label:'New',observed_condition_label:'Good',expected_location_name:'Administrative Building - QA Documentation Room',asset_office_name:'Guidance',scanned_location_text:'Guidance',scanned_by_name:'Kotloi',scanned_at:'2026-09-28 02:28:38',updated_at:'2026-09-28 02:28:38',remarks:'Shelf checked; minor signs of use.',discrepancy_status:'pending'};
function Harness() {
  const [record,setRecord] = useState(sample);
  const [open,setOpen] = useState(false);
  window.smoke = {setRecord: changes => setRecord({...sample,...changes})};
  return <main style={{padding:24}}><h1>Discrepancy Preview</h1><button id="open" onClick={()=>setOpen(true)}>View finding</button>{open && <DiscrepancyDetailsModal record={record} severity="Medium" onClose={()=>setOpen(false)} />}</main>;
}
createRoot(document.getElementById('root')).render(<Harness />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 0, strictPort: true }, logLevel: 'error' });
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

  await until(() => visible('View finding'), 'fixture');
  await evaluate(`document.getElementById('open').focus(); document.getElementById('open').click()`);
  await until(() => visible('Not reviewed yet'), 'pending finding');
  assert.equal(await evaluate(`document.querySelectorAll('.finding-comparison').length`), 1);
  assert.ok(await visible('10:28 AM PHT'));
  assert.ok(await visible('Reported office'));
  assert.equal(await visible('Reviewed by'), false);
  assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`), 'Close discrepancy details');
  for (const width of [1280, 390, 320]) {
    await command('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:width<600});
    await delay(100);
    assert.ok(await evaluate(`(() => {const d=document.querySelector('dialog'); return d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth && d.getBoundingClientRect().width<=780;})()`), 'dialog fits viewport');
    assert.ok(await evaluate(`getComputedStyle(document.querySelector('dialog')).display==='block'`));
    assert.ok(await evaluate(`(() => {
      const button = document.querySelector('.finding-close').getBoundingClientRect();
      const icon = document.querySelector('.finding-close svg').getBoundingClientRect();
      return button.width === 40 && button.height === 40
        && Math.abs((icon.left + icon.width / 2) - (button.left + button.width / 2)) < 1
        && Math.abs((icon.top + icon.height / 2) - (button.top + button.height / 2)) < 1;
    })()`), 'close icon stays centered inside its button with global styles');
    await screenshot(`pending-${width}`);
  }
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}})`);
  await click('Copy');
  await until(() => visible('Property number copied.'), 'copy feedback');
  assert.equal(await evaluate('window.copied'), 'SMP-ASSET-O02-4');
  await evaluate(`Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('denied')}}})`);
  await click('Copy');
  await until(() => visible('Copy unavailable.'), 'clipboard fallback');
  assert.equal(await evaluate(`window.getSelection().toString()`), 'SMP-ASSET-O02-4');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(() => evaluate(`!document.querySelector('dialog[open]')`), 'escape closes');
  assert.equal(await evaluate('document.activeElement.id'), 'open');
  await click('View finding');
  await until(() => visible('Not reviewed yet'), 'reopen');
  await evaluate(`window.smoke.setRecord({discrepancy_status:'confirmed',discrepancy_verified_by_name:'Ana Inspector',discrepancy_remarks:'Condition verified.',is_location_match:0,scanned_location_text:'Room 9'})`);
  await until(() => visible('Ana Inspector'), 'reviewed state');
  assert.equal(await evaluate(`document.querySelectorAll('.finding-comparison').length`), 2);
  assert.ok(await visible('Condition verified.'));
  assert.equal(await visible('Not reviewed yet'), false);
  await screenshot('reviewed-mobile');
  await evaluate(`window.smoke.setRecord({asset_id:null,asset_name:'Unknown code',property_number:null,qr_code_string:'UNKNOWN-QR',is_location_match:null,is_condition_match:null,recorded_condition_label:null,observed_condition_label:null,scanned_location_text:null})`);
  await until(() => visible('This scan did not match a registered asset.'), 'unregistered state');
  assert.equal(await evaluate(`document.querySelectorAll('.finding-comparison').length`), 0);
  await click('Close');
  await until(() => evaluate(`!document.querySelector('dialog[open]')`), 'footer close');
  assert.deepEqual(runtimeErrors, []);
  console.log('Browser checks passed: desktop and mobile layout, pending/reviewed/combined/unregistered findings, timestamps, copy success/fallback, Escape and focus restoration.');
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
