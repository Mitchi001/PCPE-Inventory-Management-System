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
const fixture = await mkdtemp(path.join(root, '.inspection-location-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-inspection-location-browser-'));
let server;
let browser;
let targetSession;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-inspection-location-layout-')) : null;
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

try {
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import axios from 'axios';
import InspectorModule from '/src/InspectorModule.jsx';
import {invalidateApiCache} from '/src/api.js';
import '/src/App.css';
import '/src/InspectorPanel.css';
window.smoke = {gets: [], posts: [], detailMode: 'normal'};
const assignment = {inspection_assignment_id: 41, asset_id: 11, asset_name: 'Fixture laptop', property_number: 'INS-11', status: 'In Progress', inspection_scope: 'Asset', inspector_name: 'Ana Inspector'};
const conditions = [{condition_rate_id: 2, condition_label: 'Good'}];
const locations = [{location_id: 3, label: 'Main Building - Storage', location_name: 'Storage', room_name: '105', building: 'Main Building', office_name: 'Property Office'}, {location_id: 4, label: 'Annex - Storage', location_name: 'Storage', room_name: '106', building: 'Annex', office_name: 'Accounting'}];
const record = {inspection_id: 1, inspection_assignment_id: 41, asset_id: 11, asset_name: 'Fixture laptop', property_number: 'INS-11', inspection_date: '2026-10-01', observed_condition_label: 'Good', observed_location_id: null, observed_location: 'Historical shelf entered before registered choices', findings: 'Saved historic findings', inspector_name: 'Ana Inspector', identity_verified: 1, location_verified: 1, condition_verified: 1};
axios.get = async (url, config = {}) => {
 const params=config.params || {}; window.smoke.gets.push({url,params});
 if (!url.endsWith('/inspections')) throw Error('Unexpected request: '+url);
 if (params.action === 'detail') {
  if (window.smoke.detailMode === 'failure') throw Object.assign(new Error('Unavailable'), {response: {data: {message: 'Inspection locations are temporarily unavailable.'}}});
  if (window.smoke.detailMode === 'slow') await new Promise(resolve=>setTimeout(resolve, 700));
  const data={assignment: {...assignment, status: window.smoke.detailMode === 'completed' ? 'Completed' : 'In Progress'}, asset: {asset_id: 11, asset_name: 'Fixture laptop', property_number: 'INS-11', location_id: window.smoke.detailMode === 'missing-current' ? 99 : 3, current_location: 'Main Building - Storage', condition_rate_id: 2, condition_label: 'Good'}, current_inspections: window.smoke.detailMode === 'completed' ? [record] : [], conditions, locations: window.smoke.detailMode === 'empty' ? [] : locations};
  if (window.smoke.detailMode === 'missing-array') delete data.locations;
  return {data};
 }
 if (params.action === 'assignments') return {data: {assignments: [assignment], conditions}};
 if (params.action === 'history') return {data: {records: [record]}};
 return {data: {stats: {total: 1, in_progress: 1, completed: 1}, assigned_inspections: [assignment], recent_inspections: []}};
};
axios.post = async (url,payload) => {window.smoke.posts.push({url, payload}); if (!url.endsWith('/inspections') || payload.action !== 'submit') throw Error('Unexpected write'); return {data: {message: 'Inspection submitted.'}};};
function App() {
 const [mode,setMode]=useState('normal');
 window.smoke.setCase=next=>{window.smoke.detailMode=next;invalidateApiCache();setMode(next);};
 return <main style={{padding:20,boxSizing:'border-box',height:'100vh',overflow:'auto'}}><InspectorModule key={mode} userInfo={{user_id:5,user_type:'Inspector'}} mode={mode==='completed'?'history':'assigned'}/></main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 4191 }, logLevel: 'error' });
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
  const open = async () => { await until(() => visible('Continue'), 'assignment list'); await click('Continue'); await until(() => evaluate(`Boolean(document.querySelector('#inspection-observed-location'))`), 'observed location selector'); };
  const footerDisabled = () => evaluate(`document.querySelector('button[form="inspector-inspection-form"]').disabled`);
  await open();
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').tagName`), 'SELECT');
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').value`), '3', 'valid current registered ID is the only default');
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').required`), true);
  assert.ok(await evaluate(`document.querySelector('#inspection-observed-location option[value="4"]').textContent.includes('Room: 106') && document.querySelector('#inspection-observed-location option[value="4"]').textContent.includes('Accounting')`), 'room and office distinguish registered choices');
  await evaluate(`document.querySelectorAll('#inspector-inspection-form input[type=checkbox]')[1].click()`);
  await input('inspection-observed-location', '4');
  assert.equal(await evaluate(`document.querySelectorAll('#inspector-inspection-form input[type=checkbox]')[1].checked`), false, 'changing observed location requires verifying it again');
  await evaluate(`document.querySelector('#inspector-inspection-form textarea').id='inspection-findings'`);
  await input('inspection-findings','Verified fixture findings');
  await evaluate(`window.smoke.detailMode='failure'`);
  await click('Refresh locations');
  await until(() => visible('Inspection locations are temporarily unavailable.'), 'location lookup failure');
  assert.equal(await footerDisabled(), true, 'failed refresh blocks stale selection');
  await evaluate(`document.querySelector('#inspector-inspection-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`);
  assert.equal(await evaluate('window.smoke.posts.length'), 0, 'programmatic submission cannot bypass missing location choices');
  await evaluate(`window.smoke.detailMode='normal'`);
  await click('Retry locations');
  await until(() => evaluate(`!document.getElementById('inspection-observed-location').disabled`), 'retry loads location choices');
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').value`), '4', 'retry preserves valid selection');
  assert.equal(await evaluate(`document.getElementById('inspection-findings').value`), 'Verified fixture findings', 'retry preserves entered findings');
  for (const width of [1440,390]) {
   await command('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<600});
   await delay(100);
   assert.ok(await evaluate(`document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1`),'form fits viewport');
   assert.ok(await evaluate(`document.getElementById('inspection-observed-location').getBoundingClientRect().right<=innerWidth`),'location selector stays within viewport');
   await screenshot('inspection-location-'+width);
  }
  await evaluate(`document.querySelectorAll('#inspector-inspection-form input[type=checkbox]').forEach(input=>{if(!input.checked)input.click()})`);
  await click('Submit inspection');
  await until(() => evaluate('window.smoke.posts.length===1'),'registered location submitted');
  assert.equal(await evaluate('window.smoke.posts[0].payload.observed_location_id'),4);
  assert.equal(await evaluate(`Object.hasOwn(window.smoke.posts[0].payload,'observed_location')`),false,'free text is no longer submitted');
  assert.equal(await evaluate(`window.smoke.posts.some(request=>!request.url.endsWith('/inspections'))`),false,'observation never writes an asset transfer');
  await evaluate(`window.smoke.setCase('missing-current')`); await open();
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').value`),'','a matching text label never substitutes for an unregistered assigned ID');
  assert.equal(await footerDisabled(),true);
  await click('Close');
  await evaluate(`window.smoke.setCase('empty')`); await open();
  assert.ok(await visible('No locations are registered.'));
  assert.equal(await footerDisabled(),true);
  assert.equal(await evaluate(`document.getElementById('inspection-observed-location').disabled`),true);
  await click('Close');
  await evaluate(`window.smoke.setCase('missing-array')`); await open();
  assert.ok(await visible('Location choices could not be loaded.'));
  assert.equal(await footerDisabled(),true);
  await click('Close');
  await evaluate(`window.smoke.setCase('failure')`);
  await until(() => visible('Continue'),'assignment ready for failed detail request'); await click('Continue');
  await until(() => visible('Retry inspection'),'failed initial detail remains recoverable');
  assert.equal(await evaluate(`document.querySelectorAll('dialog').length`),0);
  await evaluate(`window.smoke.detailMode='normal'`); await click('Retry inspection');
  await until(() => evaluate(`Boolean(document.querySelector('#inspection-observed-location'))`),'retry initial detail');
  await click('Close');
  await evaluate(`window.smoke.setCase('completed')`);
  await until(() => visible('View report'),'historic inspection list'); await click('View report');
  await until(() => visible('Historical shelf entered before registered choices'),'old location snapshot stays readable');
  assert.equal(await evaluate(`document.querySelectorAll('#inspection-observed-location').length`),0,'closed reports do not show an editable location selector');
  assert.equal(await evaluate('window.smoke.posts.length'),1,'reading historic results and retries never creates another inspection');
  assert.deepEqual(runtimeErrors,[]);
  console.log('Passed: registered location choices/default, room/office labels, ID-only submit, verification reset, failed refresh and initial-load recovery, missing/empty choices blocking, historical location snapshots, and desktop/mobile layout.');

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


