// Render the real Issuance page with mocked Axios responses; never contacts the inventory database.
// Run from inventory-frontend: node scripts/asset-transfer-browser-smoke.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = process.cwd();
const browserPath = process.env.CHROMIUM_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(browserPath, 'A local Chromium browser is required.');
const temporary = await mkdtemp(path.join(tmpdir(), 'pcpe-transfer-browser-'));
const profile = path.join(temporary, 'profile');
const entryId = path.join(root, '__asset_transfer_smoke_entry.jsx').replaceAll('\\', '/');
const entryPath = '/__asset_transfer_smoke_entry.jsx';
const photoSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#eef2f7"/><rect x="220" y="45" width="200" height="135" rx="8" fill="white" stroke="#94a3b8" stroke-width="5"/><rect x="150" y="125" width="340" height="150" rx="18" fill="#64748b"/><rect x="220" y="205" width="200" height="115" rx="4" fill="white" stroke="#94a3b8" stroke-width="4"/><path d="M245 240h150m-150 25h150m-150 25h100" stroke="#94a3b8" stroke-width="6"/><circle cx="455" cy="155" r="10" fill="#34d399"/></svg>';
const entry = `
import React from 'react'; import {createRoot} from 'react-dom/client'; import axios from 'axios';
import Issuance from '/src/Issuance.jsx'; import Maintenance from '/src/Maintenance.jsx'; import '/src/App.css';
window.requests=[]; window.failSave=false; window.slowReference=false; window.failReference=false; window.photoMode='present'; window.failPhoto=false;
window.transferMode='records'; window.transferDelay=0; window.failTransferRefreshAfterComplete=false;
window.returnMode='pending';
let transferStatus='pending';
const photo='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#eef2f7"/><rect x="220" y="45" width="200" height="135" rx="8" fill="white" stroke="#94a3b8" stroke-width="5"/><rect x="150" y="125" width="340" height="150" rx="18" fill="#64748b"/><rect x="220" y="205" width="200" height="115" rx="4" fill="white" stroke="#94a3b8" stroke-width="4"/><path d="M245 240h150m-150 25h150m-150 25h100" stroke="#94a3b8" stroke-width="6"/><circle cx="455" cy="155" r="10" fill="#34d399"/></svg>');
const asset={asset_id:7,issuance_id:12,user_id:2,first_name:'Original',last_name:'Holder',asset_name:'Printer',asset_description:'Epson fixture printer',property_number:'TEST-PRINTER-7',office_name:'Property Office',asset_value:60000,reference_type:'ICS',accountability_reference_number:'ICS-OLD',fund_source:'GF',asset_image_url:photo};
const users=[{user_id:2,first_name:'Original',last_name:'Holder'},{user_id:3,first_name:'Maria',last_name:'Clara',office_name:'Accounting Office',position:'Accountant'},{user_id:4,first_name:'Olivia',last_name:'Castro',office_name:'Library'},{user_id:5,first_name:'Inactive',last_name:'User',status_id:17}];
axios.defaults.adapter=async config=>{
  const payload=typeof config.data==='string'?JSON.parse(config.data):config.data;
  window.requests.push({method:config.method,url:config.url,params:config.params,payload});
  const response=data=>({data,status:200,statusText:'OK',headers:{},config});
  const reject=(message,extra={})=>{throw Object.assign(new Error(message),{response:{status:422,data:{message,...extra}}});};
  if(config.method==='post'){
    if(window.failSave)reject('This reference already exists. Use a new reference for this issuance.');
    if(payload.transfer_request_id===18)transferStatus=payload.action==='approve'?'approved':payload.action==='reject'?'rejected':payload.action==='transfer'?'completed':transferStatus;
    if(payload.transfer_request_id===18&&payload.action==='transfer'&&window.failTransferRefreshAfterComplete)window.transferMode='error';
    return response({message:'Transfer request updated.',document_ids:[99]});
  }
  if(config.params?.mode==='asset_photo'){
    if(window.failPhoto)reject('Unable to fetch the asset photo.');
    return response({asset_id:config.params.asset_id,asset_image:window.photoMode==='present'?'fixture laptop.svg':null,asset_image_url:window.photoMode==='missing'?null:window.photoMode==='broken'?'data:image/png;base64,broken':'http://wrong-host.invalid/fixture.svg'});
  }
  if(config.params?.mode==='generate_reference'){
    if(window.slowReference)await new Promise(resolve=>setTimeout(resolve,800));
    if(window.failReference)reject('Reference service unavailable. Enter a reference manually.');
    return response({accountability_reference_number:'ICS-GENERATED-'+config.params.user_id});
  }
  if(config.params?.mode==='form')return response({document_id:99,reference_type:'ICS',reference_number:'ICS-NEW',entity_name:'Isolated fixture',date_issued:'2026-10-13',issued_to:{name:'Maria Clara'},issued_by:{name:'Fixture custodian'},items:[{asset_id:7,quantity:1,unit:'unit',description:'Printer',property_number:'TEST-PRINTER-7',amount:60000,fund_source:'GF'}]});
  if(String(config.url).includes('transfer-requests')){
    if(window.transferDelay)await new Promise(resolve=>setTimeout(resolve,window.transferDelay));
    if(window.transferMode==='error')reject('Fixture request list unavailable.');
    const transfer={transfer_request_id:18,asset_id:7,proposed_recipient_id:3,property_number:'TEST-PRINTER-7',asset_name:'Printer',first_name:'Original',last_name:'Holder',recipient_first_name:'Maria',recipient_last_name:'Clara',status:transferStatus,reason:'Reassignment',created_at:'2026-10-13T09:00:00',reviewed_at:transferStatus==='pending'?null:'2026-10-14T09:00:00'};
    return response({transfer_requests:window.transferMode==='empty'?[]:window.transferMode==='many'?Array.from({length:23},(_,index)=>({...transfer,transfer_request_id:40+index,property_number:'TEST-BATCH-'+index,status:index%2?'pending':'approved'})):[transfer]});
  }
  if(config.params?.action==='maintenance_logs'){
    if(window.returnMode==='error')reject('Fixture return list unavailable.');
    const outcomes=[
      {maintenance_log_id:12,maintenance_type:'Return Request',maintenance_status:'resolved',asset_id:12,asset_name:'Van',property_number:'TEST-VAN-12',requested_by_user_id:2,requested_by_name:'Maria Clara',created_at:'2026-09-05',return_inspection_status:'Completed',return_disposal_status:'disposed',return_disposal_case_id:72,return_workflow_status:'completed',return_received_at:'2026-09-07'},
      {maintenance_log_id:13,maintenance_type:'Return Request',maintenance_status:'resolved',asset_id:13,asset_name:'Desktop',property_number:'TEST-DESKTOP-13',requested_by_user_id:2,requested_by_name:'Maria Clara',created_at:'2026-09-06',return_inspection_status:'Completed',return_workflow_status:'completed'},
      {maintenance_log_id:14,maintenance_type:'Disposal Evaluation Request',maintenance_status:'resolved',asset_id:14,asset_name:'Printer',property_number:'TEST-PRINTER-14',requested_by_user_id:2,requested_by_name:'Maria Clara',created_at:'2026-09-10',return_inspection_status:'Completed',return_disposal_status:'inspector_reviewed',return_disposal_case_id:74,return_workflow_status:'completed',return_received_at:'2026-09-12'}
    ];
    return response({maintenance_logs:window.returnMode==='empty'?[]:window.returnMode==='outcomes'?outcomes:[{maintenance_log_id:25,maintenance_type:'Return Request',maintenance_status:'requested',asset_id:8,asset_name:'Return fixture laptop',property_number:'TEST-RETURN-8',requested_by_user_id:2,requested_by_name:'Original Holder',created_at:'2026-10-13'},{maintenance_log_id:26,maintenance_type:'Disposal Evaluation Request',maintenance_status:'requested',asset_id:9,asset_name:'Unserviceable fixture chair',property_number:'TEST-RETURN-9',requested_by_user_id:2,requested_by_name:'Original Holder',created_at:'2026-10-13'}]});
  }
  // Simulate an already-open issuance list from before photo metadata was available.
  const record={...asset,asset_image_url:null};
  return response({issued:[window.openRequest?{...record,open_transfer_request_id:18}:record],available:[],users,offices:[],classifications:[],condition_rates:[]});
};
function Fixture(){
  const [target,setTarget]=React.useState(null);
  const [refreshKey,setRefreshKey]=React.useState(0);
  window.openTransferRequest=id=>setTarget(current=>({tab:'transfers',requestId:id,key:(current?.key||0)+1}));
  return <><div hidden={!!target}><Issuance refreshKey={refreshKey} onOpenTransferRequest={window.openTransferRequest}/></div>{target&&<Maintenance userType="Property Custodian" initialTab="requests" initialRequestTarget={target} onTransferCompleted={()=>setRefreshKey(value=>value+1)}/>}</>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
`;
let browser, server, socket;
let sequence = 0;
const pending = new Map();
const errors = [];
let acceptDiscard = false;
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt++) { if (await check()) return; await delay(100); }
  throw new Error('Timed out: ' + label + (errors.length ? '\n' + errors.join('\n') : ''));
}
function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error('Timed out: ' + method)); }, 15000);
    pending.set(id, { resolve: result => { clearTimeout(timeout); resolve(result); }, reject: error => { clearTimeout(timeout); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}
const click = selector => evaluate(`{const element=document.querySelector(${JSON.stringify(selector)});element.focus();element.click();}`);
const set = (selector, value) => evaluate(`{
  const element=document.querySelector(${JSON.stringify(selector)});
  const prototype=element.tagName==='SELECT'?HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,${JSON.stringify(value)});
  element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));
}`);
const button = label => evaluate(`{const element=[...document.querySelectorAll('button')].find(button=>button.checkVisibility()&&button.textContent.trim()===${JSON.stringify(label)});element.focus();element.click();}`);
const posts = () => evaluate(`window.requests.filter(request=>request.method==='post').length`);
async function key(name, code, modifiers = 0) {
  await command('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, modifiers });
  await command('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code, modifiers });
}
async function evidence(name) {
  if (!process.env.PCPE_TRANSFER_EVIDENCE_DIR) return;
  const screenshot = await command('Page.captureScreenshot', { format: 'png' });
  await writeFile(path.join(process.env.PCPE_TRANSFER_EVIDENCE_DIR, name + '.png'), Buffer.from(screenshot.data, 'base64'));
}

try {
  server = await createServer({ configFile: false, root, plugins: [
    { name: 'transfer-fixture', resolveId(id) { if (id === entryPath || id === entryId) return entryId; }, load(id) { if (id === entryId) return entry; }, configureServer(vite) {
      vite.middlewares.use((request, response, next) => {
        if (request.url?.split('?')[0] !== '/PCPE-Inventory-Management-System/uploads/asset_images/fixture%20laptop.svg') { next(); return; }
        response.setHeader('Content-Type', 'image/svg+xml'); response.end(photoSvg);
      });
      vite.middlewares.use('/transfer-smoke', async (_request, response, next) => { try { const html = await vite.transformIndexHtml('/transfer-smoke', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="' + entryPath + '"></script></body></html>'); response.setHeader('Content-Type', 'text/html'); response.end(html); } catch (error) { next(error); } });
    } }, react(),
  ], server: { host: '127.0.0.1', port: 5217, strictPort: true }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'browser startup');
  const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(15000) })).json();
  socket = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await Promise.race([new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); }), delay(15000).then(() => { throw new Error('Timed out connecting to browser'); })]);
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Page.javascriptDialogOpening') void command('Page.handleJavaScriptDialog', { accept: acceptDiscard });
    const promise = pending.get(message.id);
    if (promise) { pending.delete(message.id); if (message.error) promise.reject(new Error(message.error.message)); else promise.resolve(message.result); }
  });
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width: 1200, height: 850, deviceScaleFactor: 1, mobile: false });
  await command('Page.navigate', { url: server.resolvedUrls.local[0] + 'transfer-smoke' });
  await until(() => evaluate(`!!document.querySelector('.btn-transfer')`), 'issuance records');
  assert.equal(await evaluate(`[...document.querySelectorAll('.issuance-toolbar button')].some(button=>button.textContent.includes('Transfer Requests'))`), false, 'Transfer request list has moved out of Issuance');
  await click('.btn-transfer');
  await until(() => evaluate(`document.activeElement.id==='transfer-recipient-search'`), 'initial focus');
  await evaluate(`document.querySelector('.transfer-asset-dialog button[type="submit"]').focus()`);
  await key('Tab', 9);
  await until(() => evaluate(`document.activeElement.classList.contains('close-btn')`), 'Tab stays in the dialog');
  await key('Tab', 9, 8);
  await until(() => evaluate(`document.activeElement.textContent==='Review transfer'`), 'Shift+Tab stays in the dialog');
  const summary = await evaluate(`document.querySelector('.transfer-asset-summary').innerText`);
  for (const value of ['TEST-PRINTER-7', 'Epson fixture printer', 'Original Holder', 'Property Office', 'ICS-OLD']) assert.ok(summary.includes(value));
  assert.ok(await evaluate(`{const left=document.querySelector('.transfer-asset-panel').getBoundingClientRect();const right=document.querySelector('.transfer-fields').getBoundingClientRect();right.left>left.right&&Math.abs(right.top-left.top)<2}`), 'Asset panel is on the left and form is on the right');
  await until(() => evaluate(`{const image=document.querySelector('.transfer-asset-image');image?.complete&&image.naturalWidth>0}`), 'asset photo');
  assert.equal(await evaluate(`window.requests.filter(request=>request.params?.mode==='asset_photo'&&request.params.asset_id===7).length`), 1, 'Opening the dialog reads the selected photo even when the list has none');
  assert.equal(await evaluate(`new URL(document.querySelector('.transfer-asset-image').src).origin`), server.resolvedUrls.local[0].replace(/\/$/, ''), 'Uploaded photo uses the app origin and proxy');
  assert.ok(await evaluate(`{const photo=document.querySelector('.transfer-asset-photo').getBoundingClientRect();const card=document.querySelector('.transfer-asset-summary').getBoundingClientRect();photo.bottom<card.top&&!document.querySelector('.transfer-asset-summary .transfer-asset-image')}`), 'Photo appears above the separate details card');
  assert.ok((await evaluate(`document.querySelector('.transfer-asset-image').alt`)).includes('TEST-PRINTER-7'));
  await evidence('transfer-details');
  assert.equal(await evaluate(`document.querySelector('#transfer-recipient').options.length`), 3);
  await button('Review transfer');
  await until(() => evaluate(`document.activeElement.id==='transfer-recipient'`), 'invalid recipient focus');
  assert.equal(await posts(), 0);
  await set('#transfer-recipient-search', 'accounting');
  await until(() => evaluate(`document.querySelector('#transfer-recipient').options.length===2`), 'office search');
  await set('#transfer-recipient', '3');
  await evaluate('window.slowReference=true');
  await button('Generate reference');
  await set('#transfer-recipient-search', '');
  await set('#transfer-recipient', '4');
  await delay(1000);
  assert.equal(await evaluate(`document.querySelector('#transfer-reference').value`), '');
  await set('#transfer-recipient', '3');
  await evaluate('window.slowReference=false;window.failReference=true');
  await button('Generate reference');
  await until(() => evaluate(`document.querySelector('[role="alert"]')?.innerText.includes('Reference service unavailable')`), 'generation failure');
  await evaluate('window.failReference=false');
  await button('Generate reference');
  await until(() => evaluate(`document.querySelector('#transfer-reference').value==='ICS-GENERATED-3'`), 'generated ICS reference');
  await set('#transfer-reference', 'ICS-NEW');
  await set('#transfer-reason', 'Reassignment to Accounting');
  await button('Review transfer');
  await until(() => evaluate(`document.querySelector('#transfer-dialog-title').innerText==='Review transfer'`), 'review');
  assert.equal(await posts(), 0);
  assert.equal(await evaluate(`document.querySelector('.transfer-asset-dialog button[type="submit"]').disabled`), true);
  assert.ok((await evaluate(`document.querySelector('.transfer-review').innerText`)).includes('Maria Clara'));
  assert.ok(await evaluate(`document.querySelector('.transfer-review').getBoundingClientRect().left>document.querySelector('.transfer-asset-summary').getBoundingClientRect().right`), 'Review keeps the asset card on the left');
  await evidence('transfer-review');
  await key('Escape', 27);
  await until(() => evaluate(`!!document.querySelector('#transfer-reason')`), 'Escape returns to details');
  assert.equal(await evaluate(`document.querySelector('#transfer-reason').value`), 'Reassignment to Accounting');
  await button('Cancel');
  assert.equal(await evaluate(`document.querySelector('.transfer-asset-dialog').open`), true, 'Declining discard preserves the form');
  await button('Review transfer');
  await click('#transfer-handover');
  await evaluate('window.failSave=true');
  await button('Complete transfer & view form');
  await until(() => evaluate(`document.querySelector('[role="alert"]')?.innerText.includes('reference already exists')`), 'duplicate reference error');
  assert.equal(await evaluate(`document.querySelector('#transfer-handover').checked`), false);
  await button('Back to details');
  assert.equal(await evaluate(`document.querySelector('#transfer-reference').value`), 'ICS-NEW');
  assert.equal(await evaluate(`document.querySelector('#transfer-reason').value`), 'Reassignment to Accounting');
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 620, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate(`{const d=document.querySelector('.transfer-asset-dialog');const r=d.getBoundingClientRect();r.width<=390&&r.top>=0&&r.bottom<=620&&d.scrollWidth<=d.clientWidth}`), 'Mobile dialog stays within the viewport');
  assert.ok(await evaluate(`document.querySelector('.transfer-asset-panel').getBoundingClientRect().top>document.querySelector('.transfer-main-panel').getBoundingClientRect().bottom`), 'Mobile panels stack with transfer fields first');
  await evidence('transfer-mobile');
  await button('Review transfer');
  await click('#transfer-handover');
  await evaluate('window.failSave=false');
  await button('Complete transfer & view form');
  await until(() => evaluate(`!!document.querySelector('.issuance-form-paper')`), 'successful form preview');
  const payload = await evaluate(`window.requests.filter(request=>request.method==='post').at(-1).payload`);
  assert.equal(payload.current_issuance_id, 12);
  assert.equal(payload.reference_type, 'ICS');
  assert.equal(payload.handover_confirmed, true);
  assert.equal(payload.new_user_id, 3);
  assert.equal(await posts(), 2, 'Exactly one failed and one successful submission');
  await button('Close');
  await until(() => evaluate(`document.activeElement.classList.contains('btn-transfer')`), 'focus restored to transfer trigger');
  for (const photoMode of ['missing', 'broken']) {
    await evaluate(`window.photoMode=${JSON.stringify(photoMode)}`);
    await button('Refresh records');
    await delay(200);
    await click('.btn-transfer');
    await until(() => evaluate(`document.activeElement.id==='transfer-recipient-search'`), 'photo fallback dialog');
    const placeholder = photoMode === 'missing' ? 'No asset photo' : 'Asset photo unavailable';
    await until(() => evaluate(`!document.querySelector('.transfer-asset-image')&&document.querySelector('.transfer-photo-placeholder')?.innerText===${JSON.stringify(placeholder)}`), photoMode + ' photo displays a placeholder');
    assert.ok((await evaluate(`document.querySelector('.transfer-asset-summary').innerText`)).includes('TEST-PRINTER-7'));
    if (photoMode === 'missing') {
      await command('Emulation.setDeviceMetricsOverride', { width: 1200, height: 850, deviceScaleFactor: 1, mobile: false });
      await evidence('transfer-no-photo');
    }
    await button('Cancel');
  }
  await evaluate(`window.photoMode='present';window.failPhoto=true`);
  await button('Refresh records');
  await delay(200);
  await click('.btn-transfer');
  await until(() => evaluate(`document.querySelector('.transfer-photo-placeholder')?.innerText.includes('Unable to fetch the asset photo.')`), 'photo request failure');
  await set('#transfer-recipient', '3');
  await set('#transfer-reason', 'Preserve these details during photo retry');
  await evaluate('window.failPhoto=false');
  await button('Retry photo');
  await until(() => evaluate(`{const image=document.querySelector('.transfer-asset-image');image?.complete&&image.naturalWidth>0}`), 'photo retry');
  assert.equal(await evaluate(`document.querySelector('#transfer-recipient').value`), '3');
  assert.equal(await evaluate(`document.querySelector('#transfer-reason').value`), 'Preserve these details during photo retry');
  acceptDiscard = true;
  await button('Cancel');
  acceptDiscard = false;
  await evaluate('window.openRequest=true');
  await button('Refresh records');
  await delay(200);
  await click('.btn-transfer');
  await until(() => evaluate(`!!document.querySelector('.transfer-message button')`), 'open request guidance');
  await button('Open transfer request');
  await until(() => evaluate(`document.activeElement.innerText==='TR-18: TEST-PRINTER-7'`), 'navigation to the matching transfer request');
  assert.equal(await evaluate(`document.querySelector('.maint-track-head h1').innerText.trim()`), 'Requests');
  assert.equal(await evaluate(`document.querySelector('.custodian-request-tabs button[aria-pressed="true"]').textContent.trim()`), 'Transfer Requests');
  assert.equal(await evaluate(`document.querySelector('.transfer-request-dialog').open`), true);
  await evidence('transfer-request');
  await key('Escape',27);
  await until(() => evaluate(`!document.querySelector('.transfer-request-dialog')`), 'Escape closes the request dialog');
  await evidence('transfer-list');
  await button('Return Requests');
  await until(() => evaluate(`document.querySelector('.return-requests-table')?.innerText.includes('TEST-RETURN-8')`), 'return requests in their own tab');
  assert.ok(await evaluate(`document.querySelector('.return-requests-table').innerText.includes('TEST-RETURN-9')`), 'Unserviceable submissions remain in return review');
  assert.equal(await evaluate(`!!document.querySelector('[aria-label="Transfer requests"]')`), false);
  await evidence('requests-returns');
  const beforeReturnReview=await posts();
  await evaluate('window.returnMode="outcomes"');
  await button('Refresh');
  await until(() => evaluate(`document.querySelector('.return-requests-table')?.innerText.includes('Disposed · Archived')`),'return outcomes');
  assert.equal(await evaluate(`document.querySelector('.return-stage-completed .return-stage-hint').innerText`),'Follow-up needed','Disposal follow-up stays visible on its status card');
  assert.equal(await evaluate(`document.querySelector('.return-requests-table tbody tr:first-child td:first-child strong').textContent`),'#14','Disposal follow-up appears before archived records');
  assert.equal(await evaluate(`[...document.querySelectorAll('.return-stage-badge')].some(badge=>badge.textContent==='Completed')`),false,'Inspection outcomes are not all labelled Completed');
  assert.ok(await evaluate(`document.querySelector('.return-requests-table').innerText.includes('Physical receipt not recorded.')`));
  assert.ok(await evaluate(`document.querySelector('.return-requests-table').innerText.includes('Review Disposal')`));
  await evidence('returns-outcomes');
  await set('.return-workflow-toolbar select','unserviceable');
  await until(() => evaluate(`document.querySelectorAll('.return-requests-table tbody tr').length===1`),'return request type filter');
  await button('Clear filters');
  await set('.return-workflow-toolbar label:nth-of-type(3) select','action');
  assert.equal(await evaluate(`document.querySelectorAll('.return-requests-table tbody tr').length`),1);
  await set('.return-workflow-toolbar input[type="search"]','no-matching-asset');
  await until(() => evaluate(`document.querySelector('.return-workflow-empty h3')?.textContent==='No matching return requests'`),'Filtered action queue does not claim there is no pending work');
  await button('Clear filters');
  await evaluate(`{const row=[...document.querySelectorAll('.return-requests-table tbody tr')].find(row=>row.cells[0].querySelector('strong').textContent==='#13');const b=row.querySelector('.return-row-actions > button');b.focus();b.click();}`);
  await until(() => evaluate(`document.querySelector('.return-details-dialog')?.open`),'return record dialog');
  assert.equal(await evaluate(`document.querySelector('.return-details-status strong').textContent`),'Inspection Completed','Detail dialog uses the same precise outcome as the table');
  assert.ok(await evaluate(`document.querySelector('.return-details-receipt').innerText.includes('No physical receipt recorded')`));
  await key('Escape',27);
  await click('[aria-label="More actions for request 12"]');
  await until(() => evaluate(`document.querySelector('.return-actions-popover')?.innerText.includes('View Disposal Record')`),'archived disposal link remains available');
  await key('Escape',27);
  assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`),'More actions for request 12');
  await command('Emulation.setDeviceMetricsOverride', { width: 390, height: 620, deviceScaleFactor: 1, mobile: true });
  assert.ok(await evaluate(`document.querySelector('.custodian-request-tabs').scrollWidth<=document.querySelector('.custodian-request-tabs').clientWidth`), 'Request tabs fit mobile');
  await evidence('requests-mobile');
  assert.ok(await evaluate(`document.querySelector('.return-workflow').scrollWidth<=document.querySelector('.return-workflow').clientWidth`),'Return queue fits the mobile viewport');
  await evaluate(`document.querySelector('.return-requests-table').scrollIntoView({block:'start'})`);
  await evidence('returns-outcomes-mobile');
  await evaluate('window.returnMode="error"');
  await button('Refresh');
  await until(() => evaluate(`document.querySelector('.return-load-error')?.innerText.includes('Fixture return list unavailable')`),'return refresh error');
  assert.equal(await evaluate(`document.querySelectorAll('.return-requests-table tbody tr').length`),3,'Return refresh errors retain the last loaded records');
  await evaluate('window.returnMode="empty"');
  await button('Try again');
  await until(() => evaluate(`document.querySelector('.return-workflow-empty h3')?.textContent==='No return requests yet'`),'empty return queue');
  assert.equal(await evaluate(`!!document.querySelector('.return-requests-table')`),false);
  assert.equal(await evaluate(`!!document.querySelector('.return-workflow .table-pagination')`),false,'Empty queues omit pagination');
  assert.equal(await posts(),beforeReturnReview,'Reviewing return outcomes does not write records');
  await evidence('returns-empty-mobile');
  await evaluate('window.returnMode="pending"');
  await button('Transfer Requests');
  await until(() => evaluate(`document.querySelector('[aria-label="Transfer requests"]')?.innerText.includes('TR-18')`), 'transfer requests tab');
  await set('.transfer-search input','maria clara');
  assert.equal(await evaluate(`document.querySelectorAll('.transfer-requests-table tbody tr').length`),1,'Recipient search finds the request');
  await set('.transfer-search input','not-a-real-property');
  await until(() => evaluate(`document.querySelector('.transfer-empty h3')?.innerText==='No matching transfer requests'`),'filtered empty state');
  assert.equal(await evaluate(`!!document.querySelector('.transfer-requests-table')`),false,'Empty results do not leave orphan table headings');
  await button('Clear filters');
  await until(() => evaluate(`!!document.querySelector('.transfer-requests-table')`),'clear search and filters');
  await evaluate('window.openTransferRequest(18)');
  await until(() => evaluate(`document.activeElement.innerText==='TR-18: TEST-PRINTER-7'`), 'incoming navigation opens a request while already on the transfer tab');
  const beforeReject=await posts();
  await button('Reject Request');
  assert.equal(await posts(),beforeReject,'Rejecting without a reason never writes');
  assert.equal(await evaluate('document.activeElement.id'),'transfer-review-remarks');
  await set('#transfer-review-remarks','Recipient and asset checked.');
  await button('Approve Transfer');
  await until(() => evaluate(`!document.querySelector('.transfer-request-dialog')&&document.querySelector('.transfer-requests-table tbody')?.innerText.includes('Awaiting Handover')`), 'transfer approval');
  await button('Complete Transfer');
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Complete Transfer & View Form').disabled`), true, 'Approved transfers still require a reference and handover');
  await set('#transfer-request-reference', 'ICS-REQUEST-18');
  await click('.transfer-detail-handover input');
  await evaluate('window.failSave=true');
  await button('Complete Transfer & View Form');
  await until(() => evaluate(`document.querySelector('.transfer-detail-error')?.innerText.includes('reference already exists')`),'completion error stays in the request dialog');
  assert.equal(await evaluate(`document.querySelector('#transfer-request-reference').value`),'ICS-REQUEST-18','Failed completion preserves entered reference');
  assert.equal(await evaluate(`document.querySelector('.transfer-detail-handover input').checked`),false,'Failed completion requires handover confirmation again');
  await click('.transfer-detail-handover input');
  await evidence('transfer-handover-mobile');
  assert.ok(await evaluate(`{const d=document.querySelector('.transfer-request-dialog');const r=d.getBoundingClientRect();r.width<=390&&r.top>=0&&r.bottom<=620&&d.scrollWidth<=d.clientWidth}`),'Request dialog stays within the mobile viewport');
  await evaluate('window.failSave=false;window.failTransferRefreshAfterComplete=true');
  const issuanceReads=await evaluate(`window.requests.filter(request=>request.method==='get'&&request.url.endsWith('/issuance')&&!request.params).length`);
  await button('Complete Transfer & View Form');
  await until(() => evaluate(`!!document.querySelector('.issuance-form-paper')`), 'transfer form opens from Requests');
  await until(() => evaluate(`window.requests.filter(request=>request.method==='get'&&request.url.endsWith('/issuance')&&!request.params).length>${issuanceReads}`), 'retained issuance list refreshes after transfer completion');
  const requestPayload=await evaluate(`window.requests.filter(request=>request.method==='post').at(-1).payload`);
  assert.equal(requestPayload.transfer_request_id,18);
  assert.equal(requestPayload.new_user_id,3);
  assert.equal(requestPayload.handover_confirmed,true);
  await button('Close');
  await until(() => evaluate(`document.querySelector('.transfer-notice.error')?.innerText.includes('Fixture request list unavailable')`),'Refresh failure is shown separately after a successful completion and form preview');
  await evaluate('window.transferMode="records"');
  await button('Refresh');
  await until(() => evaluate(`!document.querySelector('.transfer-notice.error')&&!document.querySelector('[aria-label="Transfer requests"] [aria-busy="true"]')`),'list refresh recovers');
  await set('.transfer-request-toolbar select','all');
  await until(() => evaluate(`document.querySelector('[aria-label="Transfer requests"] tbody')?.innerText.includes('Completed')`), 'completed transfers remain in request history');
  await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await evaluate('window.transferMode="many"');
  await button('Refresh');
  await until(() => evaluate(`document.querySelector('.transfer-requests .table-pagination p')?.innerText.includes('23 matching')`),'many requests load');
  assert.equal(await evaluate(`document.querySelectorAll('.transfer-requests-table tbody tr').length`),10);
  await button('Next');
  await until(() => evaluate(`document.querySelector('.transfer-requests .table-pagination p')?.innerText.startsWith('11-20')`),'next page shows the correct range');
  await set('.transfer-search input','TEST-BATCH-22');
  await until(() => evaluate(`document.querySelectorAll('.transfer-requests-table tbody tr').length===1`),'search resets pagination to the matching row');
  await set('.transfer-search input','');
  await evidence('transfer-list-populated');
  await evaluate('window.transferMode="empty"');
  await button('Refresh');
  await until(() => evaluate(`document.querySelector('.transfer-empty h3')?.innerText==='No transfer requests yet'`),'empty account explains how requests arrive');
  assert.equal(await evaluate(`!!document.querySelector('.transfer-requests-table')`),false);
  await evidence('transfer-empty');
  await evaluate('window.transferMode="error";window.openTransferRequest(null)');
  await until(() => evaluate(`document.querySelector('.transfer-notice.error')?.innerText.includes('Fixture request list unavailable')`),'initial load error');
  assert.equal(await evaluate(`!!document.querySelector('.transfer-empty h3')`),false,'Failed initial load does not claim the account has no requests');
  await evaluate('window.transferMode="empty";window.transferDelay=350');
  await button('Try again');
  await until(() => evaluate(`document.querySelector('.transfer-empty h3')?.innerText==='No transfer requests yet'`),'retry loads the empty account');
  assert.deepEqual(errors, []);
  console.log('Return and transfer browser checks passed: precise return outcomes, disposal follow-up priority, request types, record dialog, mobile layout, empty/error/retry states; transfer search, pagination, rejection validation, approval, handover, completion form, history, and issuance refresh.');
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) { const exited = new Promise(resolve => browser.once('exit', resolve)); browser.kill(); await Promise.race([exited, delay(3000)]); }
  await server?.close();
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(tmpdir()));
  await rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
