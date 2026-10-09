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
const fixture = await mkdtemp(path.join(root, '.issuance-policy-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-issuance-browser-'));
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

try {
  await writeFile(path.join(fixture,'index.html'), '<html><body><div id="root"></div><script type="module" src="./entry.jsx"></script></body></html>');
  await writeFile(path.join(fixture,'entry.jsx'), `
import React from 'react'; import {createRoot} from 'react-dom/client'; import axios from 'axios';
import IssuanceFormPreview from '/src/IssuanceFormPreview.jsx';
const mode=new URLSearchParams(location.search).get('mode')||'legacy';
window.requests=[];const form={document_id:2,reference_type:'ICS',reference_number:'TEST-ONLY',entity_name:'Isolated fixture',date_issued:'2026-03-23',legacy:mode!=='saved',issued_to:{name:'Fixture recipient',position:'Current position'},issued_by:{name:'Fixture issuer',position:'Current issuer'},items:Array.from({length:10},(_,i)=>({asset_id:i+1,quantity:1,unit:'unit',description:'Fixture item '+i,property_number:'TEST-'+i,amount:100,date_acquired:'2026-01-01',useful_life:'5 years',fund_source:i===9?'STF':'GF'}))};
if(mode==='legacy')form.provenance={kind:'legacy_current_data_reconstruction',persisted:false,recorded_issuance_date:form.date_issued,generated_at:'2026-10-08T09:00:00+08:00',notice:'Reconstructed from current records ? not an original issuance-time snapshot or proof of signed acknowledgement.'};
axios.defaults.adapter=async config=>{window.requests.push(config.method);return {data:form,status:200,statusText:'OK',headers:{},config};};
createRoot(document.getElementById('root')).render(<IssuanceFormPreview documentIds={[2]} onClose={()=>{}}/>);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 5199, strictPort: true }, logLevel: 'error' });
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

  const origin=`http://127.0.0.1:5199/${path.basename(fixture)}/index.html`;
  const results=[];
  for (const mode of ['legacy','saved','saved-legacy']) {
    await command('Page.navigate',{url:origin+'?mode='+mode});
    await until(()=>evaluate('document.querySelectorAll(".issuance-form-paper").length===3'),'three pages / fund groups');
    await command('Emulation.setEmulatedMedia',{media:'print'});
    const state=await evaluate(`({pages:[...document.querySelectorAll('.issuance-form-paper')].map(p=>({text:p.innerText,warningVisible:getComputedStyle(p.querySelector('.issuance-form-provenance')).display!=='none'})),requests:window.requests})`);
    assert.deepEqual(state.requests,['get']);assert.equal(state.pages.length,3);
    for(const page of state.pages){
      assert.ok(page.warningVisible);assert.ok(page.text.includes('Recorded issuance date: 2026-03-23'));
      if(mode==='legacy'){assert.ok(page.text.includes('not an original issuance-time snapshot'));assert.ok(page.text.includes('View generated at: 2026-10-08T09:00:00+08:00'));assert.ok(page.text.includes('Original signing / acknowledgement date unknown'));}
      if(mode==='saved'){assert.ok(page.text.includes('SAVED SNAPSHOT'));assert.ok(!page.text.includes('RECONSTRUCTION'));assert.ok(!page.text.includes('View generated at:'));}
      if(mode==='saved-legacy'){assert.ok(page.text.includes('PREVIOUS LEGACY RECONSTRUCTION'));assert.ok(!page.text.includes('View generated at:'));}
    }
    const pdf=await command('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false});
    const bytes=Buffer.from(pdf.data,'base64');const pageCount=(bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.equal(pageCount,3,'Each logical form page prints as exactly one physical page');
    if(process.env.PCPE_PRINT_EVIDENCE_DIR)await writeFile(path.join(process.env.PCPE_PRINT_EVIDENCE_DIR,mode+'-fixture.pdf'),bytes);
    results.push({mode,logicalPages:3,pdfPages:pageCount,printLabelsPassed:true,onlyGet:true});
  }
  assert.deepEqual(errors,[]);
  if(process.env.PCPE_PRINT_EVIDENCE_DIR)await writeFile(path.join(process.env.PCPE_PRINT_EVIDENCE_DIR,'frontend-print-results.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results));
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) { const exited = new Promise(resolve => browser.once('exit', resolve)); browser.kill(); await Promise.race([exited, delay(3000)]); }
  await server?.close();
  for (const [directory, parent] of [[fixture, root], [profile, tmpdir()]]) {
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(parent));
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
