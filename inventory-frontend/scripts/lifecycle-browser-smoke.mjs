// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/lifecycle-browser-smoke.mjs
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
const fixture = await mkdtemp(path.join(root, '.lifecycle-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-lifecycle-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const screenshots = process.argv.includes('--screenshots') ? await mkdtemp(path.join(tmpdir(), 'pcpe-lifecycle-layout-')) : null;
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
  await writeFile(path.join(fixture, 'index.html'), '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div style="padding:8px 16px;background:#fff7dd;color:#624514;font:12px sans-serif">VALIDATION FIXTURE · Synthetic assets · Mocked API · No live records</div><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture, 'entry.jsx'), `
import React from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import '/src/index.css';
import Alerts from '/src/Alerts.jsx';
import '/src/App.css';
const normalOnly = new URLSearchParams(location.search).has('normal');
const fail = new URLSearchParams(location.search).has('fail');
const assets = [
 {asset_id:1,asset_name:'Normal laptop',property_number:'N-1',risk_level:'normal',life_percent:39,useful_life_years:5},
 {asset_id:2,asset_name:'Old printer',property_number:'O-1',risk_level:'replacement_due',life_percent:120,useful_life_years:5},
 {asset_id:3,asset_name:'Damaged chair',property_number:'C-1',risk_level:'critical_condition',life_percent:20,useful_life_years:5,condition_score:75,triggered_rules:['Poor condition']},
 {asset_id:4,asset_name:'Aging desk',property_number:'W-1',risk_level:'near_eol',life_percent:85,useful_life_years:5},
 {asset_id:5,asset_name:'Nearer normal',property_number:'N-2',risk_level:'normal',life_percent:60,useful_life_years:2}
].filter(item => !normalOnly || item.risk_level === 'normal').map(item => ({...item,office_id:1,office_name:'CFMS Office',classification_name:'Equipment',date_added:'2026-09-01'}));
window.smoke = { reviews: [], posts: [], failSave: false, today: '2026-09-27', inspections: [], inspectionRecords: [], evidenceVersion: 'evidence-1', failAi: false, refreshers: [] };
const nativeInterval = window.setInterval.bind(window);
window.setInterval = (callback, ms, ...args) => {
  if (ms === 15000) window.smoke.refreshers.push(callback);
  return nativeInterval(callback, ms, ...args);
};
window.smoke.refresh = () => Promise.all(window.smoke.refreshers.map(callback => callback()));
axios.defaults.adapter = async config => {
 if(fail) throw Error('Test load failure');
 if (config.method === 'post' && JSON.parse(config.data).action === 'generate_ai_risk_narrative') {
   if (window.smoke.failAi) throw Error('Test AI failure');
   const review = window.smoke.reviews.find(r => r.asset_id === JSON.parse(config.data).asset_id);
   return {data:{narrative_context_version:window.smoke.evidenceVersion,review_id:review?.review_id,inspection_status:window.smoke.inspections.find(i=>i.inspection_assignment_id === review?.inspection_assignment_id)?.status || null,narrative:{risk_escalation:'Past the benchmark; recorded condition is Good.',risk_basis:'Use the recorded inspection evidence and verification gaps.',recommendation:'Follow the latest recorded review decision.',generated_at:'2026-09-27T12:00:00+08:00'}},status:200,statusText:'OK',headers:{},config};
 }
 if (config.url.endsWith('/lifecycle-reviews')) {
   let data;
   if (config.method === 'post') {
     const body = JSON.parse(config.data);
     window.smoke.posts.push(body);
     await new Promise(resolve => setTimeout(resolve, 150));
     if (window.smoke.failSave) throw Error('Test save failure');
     const review = {...body,review_id:window.smoke.reviews.length+1,reviewer_name:'Test Custodian',created_at:window.smoke.today+' 12:00:00',risk_level:assets.find(a=>a.asset_id === body.asset_id)?.risk_level,inspection_assignment_id:body.outcome === 'refer_inspection' ? 12 : body.inspection_assignment_id};
     if (body.outcome === 'refer_inspection') window.smoke.inspections.push({inspection_assignment_id:12,asset_id:body.asset_id,status:'Assigned'});
     window.smoke.reviews.unshift(review);
     data = {review};
   } else if (config.params?.asset_id) {
     data = {history:window.smoke.reviews.filter(r=>r.asset_id === config.params.asset_id),inspectors:[{user_id:3,first_name:'Test',last_name:'Inspector'}],inspections:window.smoke.inspections.filter(i=>i.asset_id === config.params.asset_id),disposal_cases:[],inspection_records:window.smoke.inspectionRecords.filter(i=>i.asset_id === config.params.asset_id),today:window.smoke.today,can_assign_inspection:true};
   } else data = {reviews:window.smoke.reviews.filter((r,index,list)=>list.findIndex(other=>other.asset_id === r.asset_id) === index).map(r=>({...r,inspection_status:window.smoke.inspections.find(i=>i.inspection_assignment_id === r.inspection_assignment_id)?.status || null})),today:window.smoke.today};
   return {data,status:200,statusText:'OK',headers:{},config};
 }
 return {data:{risk_assets:assets.map(asset=>({...asset,narrative_context_version:window.smoke.evidenceVersion,...(window.smoke.summaryCase && asset.asset_id === 2 ? {recorded_condition:'New',condition_review_recommended:true,physical_count_overdue:true,verification_due_date:'2021-01-01',verification_baseline_source:'acquisition_date',narrative_context:{latest_completed_inspection:{inspection_assignment_id:12,inspection_date:'2026-09-27',findings:'Laptop operates normally.'}},action_items:[{id:'verification',title:'Arrange committee physical verification',detail:'A technical inspection does not complete committee physical verification.',owner:'Property Custodian / Inventory Committee'},{id:'location_type',title:"Set the asset's location use",detail:'Choose Single location or Multiple locations in the asset record.',owner:'Property Custodian'},{id:'condition',title:'Review whether the recorded condition is still current',detail:'Check the latest inspection evidence before updating the condition.',owner:'Property Custodian / Inspector'}]}:{}),...(window.smoke.validation && asset.asset_id === 1 ? {age_known:false,condition_known:false,recorded_condition:'Unknown',assessment_status:'needs_validation',life_percent:null,validation_issues:['Acquisition date requires validation','Recorded condition requires validation'],rule_evidence:[{category:'Verification',rule:'Verification overdue',detail:'No confirmed absence recorded; reconcile the count schedule.'}]} : {})})),ai_assistant:{enabled:true},near_eol_stats:{warning:normalOnly?0:1,critical:normalOnly?0:1,overdue:normalOnly?0:1,est_replacement_value:normalOnly?0:12000,pending_replacements:normalOnly?0:2}},status:200,statusText:'OK',headers:{},config};
};
const root = createRoot(document.getElementById('root'));
let revision = 0;
window.smoke.reload = () => root.render(<Alerts key={++revision} userType="Property Custodian" />);
window.smoke.reload();
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 5227, strictPort: true }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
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
  await until(() => visible('Showing 5 of 5 assets'), 'assets loaded');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.lifecycle-table tbody tr td:first-child strong')].map(el=>el.textContent)`), ['Old printer','Damaged chair','Aging desk','Nearer normal','Normal laptop']);
  assert.ok(await visible('120%'));
  assert.ok(await visible('1.0 yrs past useful life'));
  assert.ok(await visible('Poor condition'));
  await click('How risk is calculated');
  await until(() => visible('Base Life-Used Status'), 'help expands');
  await click('How risk is calculated');
  await evaluate(`document.querySelector('.near-eol-kpi.warning').click()`);
  await until(() => visible('Showing 1 of 5 assets'), 'warning card filters');
  assert.ok(await visible('Aging desk'));
  await click('Clear filters');
  await until(() => visible('Showing 5 of 5 assets'), 'reset filters');
  await evaluate(`window.scrollTo(0, 120)`);
  const tableScroll = await evaluate(`window.scrollY`);
  await evaluate(`document.getElementById('lifecycle-review-2').click()`);
  await until(() => evaluate(`!!document.querySelector('#lifecycle-asset-detail:modal')`), 'asset details modal');
  assert.ok(await evaluate(`document.activeElement.getAttribute('aria-label') === 'Close asset details'`));
  assert.ok(await evaluate(`document.querySelector('.lifecycle-table').isConnected`), 'table remains mounted');
  assert.ok(await visible('Recorded condition'));
  assert.ok(await visible('No review recorded'));
  assert.equal(await evaluate(`document.querySelector('.lifecycle-additional-info').open`), false);
  assert.ok(await evaluate(`document.querySelector('.lifecycle-action-panel').contains(document.querySelector('.lifecycle-ai-section'))`), 'AI is part of the action section');
  assert.equal(await evaluate(`document.querySelectorAll('.lifecycle-ai-section').length`), 1, 'only one explanation section');
  await evaluate(`document.querySelector('.lifecycle-additional-info summary').click()`);
  assert.ok(await visible('No physical count recorded'));
  await evaluate(`document.querySelector('.lifecycle-additional-info summary').click()`);
  assert.equal(await visible('Risk-Adjusted Useful Life'), false);
  assert.equal(await visible('Risk Life Deduction'), false);
  assert.equal(await evaluate(`document.querySelectorAll('#lifecycle-asset-detail .near-eol-progress').length`), 1);
  const headerTop = await evaluate(`document.querySelector('#lifecycle-asset-detail .detail-head').getBoundingClientRect().top`);
  await screenshot('detail-desktop');
  await evaluate(`document.querySelector('#lifecycle-asset-detail .near-eol-detail-body').scrollTop = 400`);
  assert.equal(await evaluate(`document.querySelector('#lifecycle-asset-detail .detail-head').getBoundingClientRect().top`), headerTop, 'header stays visible while content scrolls');
  await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  await command('Input.dispatchKeyEvent', {type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
  assert.ok(await evaluate(`document.querySelector('#lifecycle-asset-detail').contains(document.activeElement)`), 'keyboard focus stays inside modal');
  await click('Explain these actions with AI');
  await until(() => visible('EXPLANATION OF THESE ACTIONS'), 'action explanation generated');
  assert.equal(await evaluate(`document.querySelector('.lifecycle-explanation-context').open`), false);
  await evaluate(`document.querySelector('.lifecycle-explanation-context summary').click()`);
  assert.ok(await visible('CURRENT ASSESSMENT'));
  assert.ok(await visible('NEXT ACTION'));
  assert.ok(await visible('Generated:'));
  assert.equal(await visible('Outdated explanation:'), false);
  await evaluate(`window.smoke.evidenceVersion = 'evidence-2'; window.smoke.refresh()`);
  await until(() => visible('Outdated explanation:'), 'changed evidence marks existing narrative outdated');
  await evaluate(`window.smoke.failAi = true`);
  await click('Regenerate action explanation');
  await until(() => visible('The AI provider could not generate a narrative right now.'), 'AI error is visible');
  assert.ok(await visible('Outdated explanation:'), 'failure does not silently make old narrative current');
  await evaluate(`window.smoke.failAi = false`);
  await click('Regenerate action explanation');
  await until(async () => !(await visible('Outdated explanation:')), 'regeneration uses latest evidence');
  await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await command('Input.dispatchKeyEvent', {type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(() => evaluate(`!document.getElementById('lifecycle-asset-detail')`), 'Escape closes details');
  assert.ok(await evaluate(`document.activeElement.id === 'lifecycle-review-2'`));
  assert.equal(await evaluate(`window.scrollY`), tableScroll, 'table scroll position restored');
  await command('Emulation.setDeviceMetricsOverride', {width:390,height:900,deviceScaleFactor:1,mobile:true});
  await evaluate(`document.getElementById('lifecycle-review-2').click()`);
  await until(() => evaluate(`!!document.querySelector('#lifecycle-asset-detail:modal')`), 'mobile details');
  assert.ok(await evaluate(`(() => { const facts = document.querySelector('.lifecycle-detail-facts').getBoundingClientRect(); const ai = document.querySelector('.lifecycle-ai-section').getBoundingClientRect(); return ai.bottom <= facts.top; })()`), 'mobile action explanation precedes detailed evidence');
  assert.ok(await evaluate(`(() => { const d = document.querySelector('#lifecycle-asset-detail'); const r = d.getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight && d.scrollWidth <= d.clientWidth; })()`), 'fullscreen mobile without horizontal overflow');
  await screenshot('detail-mobile');
  await evaluate(`document.querySelector('[aria-label="Close asset details"]').click()`);
  await until(() => evaluate(`!document.getElementById('lifecycle-asset-detail')`), 'close details');
  assert.ok(await evaluate(`document.activeElement.id === 'lifecycle-review-2'`));
  await command('Emulation.setDeviceMetricsOverride', {width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const field = (name, value) => evaluate(`(() => { const el = document.querySelector('[name="'+${JSON.stringify(name)}+'"]'); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); })()`);
  await click('Needs review (3)');
  await until(() => visible('Record initial review'), 'decision queue');
  await click('Record review');
  await until(() => visible('No review recorded yet'), 'summary first');
  assert.equal(await evaluate(`document.querySelectorAll('dialog form').length`), 0);
  await evaluate(`document.querySelector('dialog .lifecycle-review-primary').click()`);
  await until(() => visible('Decision and reason'), 'new review form');
  await field('remarks', 'Refer to the Inspector for technical assessment.');
  await field('next_review_date', '2026-10-01');
  await field('outcome', 'refer_inspection');
  await field('inspector_id', '3');
  assert.equal(await evaluate(`document.querySelector('[name="findings"]').required`), false);
  await evaluate('window.smoke.failSave = true');
  await click('Save review');
  await until(() => visible('Your entries are preserved'), 'save failure');
  assert.equal(await evaluate(`document.querySelector('[name="remarks"]').value`), 'Refer to the Inspector for technical assessment.');
  await evaluate('window.smoke.failSave = false');
  await click('Save review');
  await until(() => visible('Review recorded.'), 'save success');
  assert.equal(await evaluate('window.smoke.posts[0].submission_key === window.smoke.posts[1].submission_key'), true);
  assert.equal(await evaluate(`document.querySelectorAll('dialog form').length`), 0);
  await evaluate(`document.querySelector('[aria-label="Close lifecycle review"]').click()`);
  await until(() => visible('Awaiting inspection (1)'), 'referral leaves decision queue');
  await click('Awaiting inspection (1)');
  await click('View review');
  await until(() => visible('Inspection #12 - Assigned'), 'inspection status');
  await screenshot('01-awaiting-summary');
  await evaluate(`document.querySelector('[aria-label="Close lifecycle review"]').click()`);
  await evaluate(`window.smoke.inspections[0].status = 'Completed'; window.smoke.inspectionRecords = [{inspection_id:1,inspection_assignment_id:12,asset_id:2,inspection_date:'2026-09-27',findings:'Laptop operates normally.',remarks:'Continue lifecycle monitoring.'}]; window.smoke.reload();`);
  await until(() => visible('Needs review (3)'), 'completed inspection returns to decision queue');
  await click('Needs review (3)');
  await until(() => visible('Inspection completed \u2014 record decision'), 'next action reflects completion');
  await click('View review');
  await until(() => visible('Record follow-up'), 'existing review summary');
  await click('View inspection');
  await until(() => visible('Laptop operates normally.'), 'single inspection evidence section');
  assert.equal(await evaluate(`document.querySelector('dialog').innerText.split('Laptop operates normally.').length - 1`), 1);
  await click('Record follow-up');
  await until(() => visible('Decision and reason'), 'follow-up editor');
  assert.equal(await evaluate(`document.querySelector('[name="inspection_assignment_id"]').value`), '12', 'completed inspection automatically linked');
  await field('remarks', 'Continue monitoring based on the completed inspection.');
  await field('next_review_date', '2026-10-30');
  await click('Save review');
  await until(() => visible('Review recorded.'), 'follow-up saved');
  assert.equal(await evaluate(`document.querySelectorAll('dialog form').length`), 0);
  assert.equal(await evaluate(`document.querySelector('dialog .lifecycle-review-history').open`), false, 'earlier reviews collapsed');
  await screenshot('02-monitoring-summary');
  await command('Emulation.setDeviceMetricsOverride', {width:390,height:900,deviceScaleFactor:1,mobile:true});
  await delay(100);
  assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`));
  await screenshot('03-monitoring-mobile');
  await evaluate(`document.querySelector('[aria-label="Close lifecycle review"]').click()`);
  await until(() => visible('Needs review (2)'), 'monitoring leaves decision queue');
  await click('Monitoring / Follow-ups (1)');
  await until(() => visible('Follow-up scheduled'), 'monitoring queue');
  assert.ok(await visible('Overdue'), 'risk remains visible');
  await click('View review');
  await until(() => visible('View earlier reviews (1)'), 'history retained on reopening');
  assert.equal(await evaluate(`document.querySelectorAll('dialog form').length`), 0);
  await click('Record follow-up');
  await click('Cancel');
  assert.equal(await evaluate(`document.querySelectorAll('dialog form').length`), 0);
  await evaluate(`document.querySelector('[aria-label="Close lifecycle review"]').click()`);
  await evaluate(`window.smoke.today = '2026-10-30'; window.smoke.reload()`);
  await until(() => visible('1 lifecycle follow-up due.'), 'due reminder');
  await click('View reviews due');
  await until(() => visible('Follow-up due today'), 'due asset returns to decision queue');
  await command('Emulation.setDeviceMetricsOverride', {width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await screenshot('04-needs-review-queue');
  await click('Assets (5 total)');
  await evaluate(`document.getElementById('lifecycle-review-2').click()`);
  await until(() => visible('Continue monitoring'), 'latest recorded decision in asset details');
  await click('Explain these actions with AI');
  await until(() => visible('EXPLANATION OF THESE ACTIONS'), 'narrative generated with latest review');
  assert.equal(await visible('Outdated explanation:'), false);
  await screenshot('detail-narrative');
  await evaluate(`document.querySelector('[aria-label="Close asset details"]').click()`);
  for (const width of [1600, 1280, 390]) {
    await command('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:width<600});
    await delay(100);
    assert.ok(await evaluate(`document.documentElement.scrollWidth <= innerWidth + 1`));
    await screenshot('assets-' + width);
  }
  await command('Emulation.setDeviceMetricsOverride', {width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await evaluate(`window.smoke.summaryCase = true; window.smoke.refresh()`);
  await evaluate(`document.getElementById('lifecycle-review-2').click()`);
  await until(() => visible('Arrange committee physical verification'), 'outstanding actions visible without AI');
  assert.ok(await visible('Benchmark exceeded'));
  assert.ok(await visible('Verification overdue'));
  assert.ok(await visible('Review whether the recorded condition is still current'));
  assert.ok(await visible('Laptop operates normally.'));
  assert.ok(await visible('Schedule calculated from acquisition date'));
  for (const width of [1600, 1280, 1000, 900, 390, 320]) {
    await command('Emulation.setDeviceMetricsOverride', {width,height:900,deviceScaleFactor:1,mobile:width<600});
    await evaluate(`document.querySelector('#lifecycle-asset-detail .near-eol-detail-body').scrollTop = 0`);
    assert.ok(await evaluate(`(() => {
      const status = document.querySelector('.lifecycle-status-column').getBoundingClientRect();
      const actions = document.querySelector('.lifecycle-action-panel').getBoundingClientRect();
      const evidence = document.querySelector('.lifecycle-detail-columns').getBoundingClientRect();
      const body = document.querySelector('#lifecycle-asset-detail .near-eol-detail-body');
      const cards = [...document.querySelectorAll('.lifecycle-status-grid > div')].map(card => card.getBoundingClientRect());
      if (body.scrollWidth > body.clientWidth + 1) return false;
      return innerWidth >= 1000
        ? actions.left >= status.right && Math.abs(actions.top - status.top) < 1
          && Math.abs(evidence.left - status.left) < 1 && evidence.top >= status.bottom
          && status.width > actions.width && Math.abs(cards[0].top - cards[1].top) < 1 && cards[2].top > cards[0].top
        : actions.top >= status.bottom && evidence.top >= actions.bottom;
    })()`), 'desktop columns and mobile stacking fit at ' + width);
    await screenshot('two-column-layout-' + width);
  }
  await command('Emulation.setDeviceMetricsOverride', {width:1280,height:900,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate(`document.querySelector('.lifecycle-evidence-details').open`), false, 'evidence starts collapsed');
  assert.ok(await evaluate(`document.querySelector('.lifecycle-action-panel').getBoundingClientRect().top < document.querySelector('.lifecycle-detail-columns').getBoundingClientRect().top`), 'actions precede evidence and AI');
  assert.equal(await evaluate(`document.querySelector('.lifecycle-action-details').open`), false, 'long action details start collapsed');
  const checklistBefore = await evaluate(`document.querySelector('.lifecycle-action-checklist').innerText`);
  assert.ok(checklistBefore.includes('Property Custodian'));
  assert.ok(await visible('2026-10-30'));
  await evaluate(`window.smoke.failAi = true`);
  await evaluate(`document.querySelector('.near-eol-ai-btn').click()`);
  await until(() => visible('The AI provider could not generate a narrative right now.'), 'failure remains separate from checklist');
  assert.equal(await evaluate(`document.querySelector('.lifecycle-action-checklist').innerText`), checklistBefore, 'AI failure preserves required actions');
  await evaluate(`window.smoke.failAi = false`);
  await evaluate(`document.querySelector('.near-eol-ai-btn').click()`);
  await until(async () => (await visible('EXPLANATION OF THESE ACTIONS')) && !(await visible('The AI provider could not generate a narrative right now.')) && !(await visible('Generating...')), 'AI can explain the checklist');
  assert.equal(await evaluate(`document.querySelector('.lifecycle-action-checklist').innerText`), checklistBefore, 'generation preserves actions and responsibilities');
  await evaluate(`document.querySelector('#lifecycle-asset-detail .near-eol-detail-body').scrollTop = 300`);
  await screenshot('action-summary-desktop');
  await command('Emulation.setDeviceMetricsOverride', {width:390,height:900,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate(`document.querySelector('#lifecycle-asset-detail .near-eol-detail-body').scrollWidth <= innerWidth`), 'action summary fits mobile');
  await screenshot('action-summary-mobile');
  await click('View review / record follow-up');
  await until(() => evaluate(`!!document.querySelector('.lifecycle-review-dialog:modal')`), 'summary opens review');
  await evaluate(`document.querySelector('[aria-label="Close lifecycle review"]').click()`);
  await command('Emulation.setDeviceMetricsOverride', {width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await evaluate(`window.smoke.validation = true; window.smoke.refresh()`);
  await until(() => visible('1 Needs validation'), 'unknown data is not included in normal count');
  await evaluate(`document.getElementById('lifecycle-review-1').click()`);
  await until(() => visible('Unknown age - needs validation'), 'unknown age is not zero age');
  assert.equal(await evaluate(`document.querySelectorAll('#lifecycle-asset-detail .near-eol-progress').length`), 0);
  assert.ok(await visible('Unknown'));
  await evaluate(`document.querySelector('.lifecycle-evidence-details summary').click()`);
  assert.ok(await visible('No confirmed absence recorded')); 
  assert.equal(await evaluate(`document.querySelector('#lifecycle-asset-detail').innerText.includes('Recorded condition is Good')`), false);
  await screenshot('detail-needs-validation');
  await evaluate(`document.querySelector('[aria-label="Close asset details"]').click()`);
  await click('Needs review (4)');
  await until(() => visible('Validate incomplete asset records'), 'validation appears in decision queue');
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?normal=1`});
  await until(() => visible('All 2 assets are currently rated Normal.'), 'normal summary');
  await command('Page.navigate', {url:`http://127.0.0.1:${address.port}/${path.basename(fixture)}/index.html?fail=1`});
  await until(() => visible('Asset data is unavailable.'), 'load failure');
  assert.ok(!(await visible('currently rated Normal')));
  assert.deepEqual(runtimeErrors, []);
  console.log('Lifecycle browser checks passed: compact required checklist, optional AI within actions, actions preserved after generation and provider failure, action-first status summary, condition review prompt, verification baseline, collapsed evidence, review navigation, single age bar, recorded condition/review, narrative sections/timestamp, stale evidence and regeneration failure, summary first, follow-up editing, retry safety, inspection evidence, exclusive queues, due-date transition, risk preservation, desktop/mobile layouts, filters and load errors.');
  if (screenshots) console.log('Screenshots: ' + screenshots);
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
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
