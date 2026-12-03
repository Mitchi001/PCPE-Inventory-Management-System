// Real dashboard and findings screens with isolated API fixtures; no inventory data is changed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = process.cwd();
const browserPath = process.env.CHROMIUM_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(browserPath, 'A local Chromium browser is required.');
const temporary = await mkdtemp(path.join(tmpdir(), 'pcpe-clerk-dashboard-'));
const evidenceDirectory = process.env.PCPE_DASHBOARD_EVIDENCE_DIR || temporary;
await mkdir(evidenceDirectory, { recursive: true });
const entryPath = '/__clerk_dashboard_smoke.jsx';
const entryId = path.join(root, '__clerk_dashboard_smoke.jsx').replaceAll('\\', '/');
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';import axios from 'axios';import '/src/App.css';
import ClerkInventoryDashboard from '/src/ClerkInventoryDashboard.jsx';import Findings from '/src/ClerkInventoryDiscrepancyPreview.jsx';
window.requests=[];window.mode='current';window.failMonitor=false;window.failSessions=false;
const session=(id=10)=>({inventory_count_session_id:id,session_name:id===9?'Inventory 2025':'Inventory 2026',inventory_year:id===9?2025:2026,scope_type:'all',status_id:id===9?14:window.mode==='paused'?16:window.mode==='planned'?12:13,started_at:'2026-09-07 03:47:19',scope_label:'All eligible assets'});
const records=()=>Array.from({length:8},(_,i)=>({inventory_count_id:i+1,asset_id:i+1,asset_name:i%2?'Printer':'Laptop',property_number:'TEST-'+(i+1),scanned_by_name:'Carla Inventory',scanned_by_user_id:4,scanned_at:'2026-10-01 08:36:04',scan_status_label:i===7?'Matched':'Condition Mismatch',discrepancy_status:i<4?'pending':i===4?'reinspection':'confirmed',observed_condition_label:'Poor',recorded_condition_label:'Good',scanned_location_name:'Office A',scanned_location_text:i===1?null:'Office A',expected_location_name:'Office A',remarks:'Fixture scan '+(i+1),discrepancy_remarks:i===4?'Please check again.':''}));
axios.defaults.adapter=async config=>{
  const payload=typeof config.data==='string'?JSON.parse(config.data):config.data;
  window.requests.push({url:config.url,method:config.method,params:config.params,payload});
  const response=data=>({data,status:200,statusText:'OK',headers:{},config});
  const fail=message=>{throw Object.assign(new Error(message),{response:{status:503,data:{message}}});};
  if(config.method==='post'){
    if(String(config.url).endsWith('/inventory-sessions')&&payload.action==='helper_session_cards')return response({sessions:[]});
    throw Error('Unexpected fixture write: '+JSON.stringify(payload));
  }
  if(String(config.url).endsWith('/inventory-sessions')){
    if(config.params?.mode==='monitor'){
      if(window.failMonitor)fail('Fixture monitor unavailable.');
      if(window.mode==='loading')await new Promise(resolve=>{window.releaseMonitor=resolve});
      const empty=window.mode==='empty';const missing=window.mode==='missing-summary';
      return response({selected_session:session(Number(config.params.session_id)),stats:{unique_scanned_assets:empty?0:8,target_assets:80,remaining_assets:empty?80:72,completion_percent:empty?0:10,my_scans:6,total_scanned:10},verification_summary:missing?null:{total:80,completed:empty?0:1,remaining:empty?80:79,pending:empty?80:79,recheck:0,found:empty?0:1,not_found:0},review_summary:missing?null:{pending:empty?0:4,reviewed:6,recheck:window.mode==='recheck'?1:0,unknown:window.mode==='recheck'?1:0},helper_activity:window.mode==='helpers'?[{id:1,invitation_id:1,helper_name:'Helper One',access_status:'Joined',total_scans:1,office_name:'Office A'}, {id:1,invitation_id:2,helper_name:'Helper One',access_status:'Joined',total_scans:1,office_name:'Office B'}, {id:2,invitation_id:3,helper_name:'Expired Helper',access_status:'Expired'}]:[],latest_scans:empty?[]:records(),scan_contributors:[]});
    }
    if(window.failSessions)fail('Fixture sessions unavailable.');
    return response({inventory_year:2026,sessions:window.mode==='no-session'?[]:[session(),session(9)],current_session:window.mode==='no-session'?null:session()});
  }
  if(String(config.url).endsWith('/inventory-counts'))return response(config.params?.view==='version'?{version:{total_scans:10}}:{records:records().filter(row=>row.scan_status_label!=='Matched')});
  throw Error('Unexpected API request: '+config.url);
};
const userInfo={user_id:4,user_type:'Clerk Inventory'};
function Fixture(){const [page,setPage]=React.useState('dashboard');const [target,setTarget]=React.useState({});const [key,setKey]=React.useState(0);
  window.resetDashboard=mode=>{window.mode=mode;window.lastNavigation=null;setPage('dashboard');setKey(value=>value+1);};
  const navigate=(destination,options={})=>{window.lastNavigation={destination,options};if(destination==='discrepancyPreview'){setTarget({...options,key:Date.now()});setPage('findings');}};
  return <><div hidden={page!=='dashboard'}><ClerkInventoryDashboard key={key} userInfo={userInfo} onNavigate={navigate} isActive={page==='dashboard'}/></div>{target.key&&<div hidden={page!=='findings'}><Findings userInfo={userInfo} isActive={page==='findings'} initialIssue={target.issue} initialStatus={target.status} initialSessionId={target.sessionId} initialIssueKey={target.key}/></div>}</>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
`;
let server, browser, targetSession;
let sequence=0;
const pending=new Map(), errors=[];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check,label){for(let i=0;i<120;i++){if(await check())return;await delay(100);}throw Error('Timed out: '+label+'\n'+errors.join('\n'));}
function command(method,params={}){const id=++sequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(Error('Timed out: '+method));},15000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});browser.stdio[3].write(JSON.stringify({id,method,params,...(targetSession?{sessionId:targetSession}:{})})+'\0');});}
async function evaluate(expression){let result;try{result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});}catch(error){throw Error(error.message+' while evaluating: '+expression);}if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;}
const click=selector=>evaluate(`{const element=document.querySelector(${JSON.stringify(selector)});if(!element)throw Error('Missing selector: '+${JSON.stringify(selector)});element.focus();element.click();}`);
const button=label=>evaluate(`{const scope=document.querySelector('dialog[open]')||document;const element=[...scope.querySelectorAll('button')].find(element=>element.checkVisibility()&&element.textContent.trim()===${JSON.stringify(label)});if(!element)throw Error('Missing button: '+${JSON.stringify(label)});element.focus();element.click();}`);
const setSelect=(selector,value)=>evaluate(`{const element=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(element,${JSON.stringify(value)});element.dispatchEvent(new Event('change',{bubbles:true}));}`);
const ready=()=>until(()=>evaluate(`document.querySelector('.clerk-dashboard-work')?.getAttribute('aria-busy')==='false'&&document.querySelector('.clerk-dashboard-work-card strong')?.innerText==='72'`),'dashboard ready');
async function reset(mode='current'){await evaluate(`window.resetDashboard(${JSON.stringify(mode)})`);await until(()=>evaluate(`document.querySelector('.inventory-dashboard-current-panel')?.getAttribute('aria-busy')==='false'`),'reset '+mode);}
async function evidence(name){const capture=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(path.join(evidenceDirectory,name+'.png'),Buffer.from(capture.data,'base64'));}
async function escape(){await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});}
try{
  server=await createServer({root,configFile:false,plugins:[{name:'clerk-dashboard-fixture',resolveId(id){if(id===entryPath||id===entryId)return entryId;},load(id){if(id===entryId)return entry;},configureServer(vite){vite.middlewares.use('/clerk-dashboard-smoke',async(_request,response,next)=>{try{const html=await vite.transformIndexHtml('/clerk-dashboard-smoke','<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f3f9"><div id="root"></div><script type="module" src="'+entryPath+'"></script></body></html>');response.setHeader('Content-Type','text/html');response.end(html);}catch(error){next(error);}});}},react()],server:{host:'127.0.0.1',port:5228,strictPort:true},logLevel:'error'});
  await server.listen();
  browser=spawn(browserPath,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-pipe','--user-data-dir='+path.join(temporary,'profile'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
  let protocolBuffer='';browser.stdio[4].setEncoding('utf8');browser.stdio[4].on('data',chunk=>{protocolBuffer+=chunk;let boundary;while((boundary=protocolBuffer.indexOf('\0'))!==-1){const message=JSON.parse(protocolBuffer.slice(0,boundary));protocolBuffer=protocolBuffer.slice(boundary+1);if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);const promise=pending.get(message.id);if(promise){pending.delete(message.id);if(message.error)promise.reject(Error(message.error.message));else promise.resolve(message.result);}}});
  const target=await command('Target.createTarget',{url:'about:blank'});targetSession=(await command('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
  await command('Runtime.enable');await command('Page.enable');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:server.resolvedUrls.local[0]+'clerk-dashboard-smoke'});await ready();
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card strong')].map(item=>item.textContent)`),['72','79','4']);
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-progress-heading strong')].map(item=>item.textContent)`),['8 / 80','1 / 80'],'Unique scanned assets remain distinct from committee verification');
  assert.equal(await evaluate(`document.body.innerText.includes('Items Needing Attention')`),false);
  assert.equal(await evaluate(`document.querySelector('.clerk-dashboard-helper-count').textContent`),'0');
  assert.equal(await evaluate(`document.querySelector('#dashboard-helper-contributions').open`),false);
  assert.equal(await evaluate(`document.querySelectorAll('.clerk-dashboard-recent tbody tr').length`),5);
  assert.equal(await evaluate(`document.querySelectorAll('.clerk-dashboard-recent td details').length`),0);
  assert.equal(await evaluate(`document.querySelector('.clerk-dashboard-scan-time').textContent`),'Oct 1, 2026, 4:36 PM PHT','Scan timestamps keep the existing UTC to Philippine time conversion');
  await evidence('clerk-dashboard-desktop');
  await click('.clerk-dashboard-work-card:nth-child(1)');assert.deepEqual(await evaluate('window.lastNavigation'),{destination:'scannedAssets',options:{view:'missing',year:2026}});
  await click('.clerk-dashboard-work-card:nth-child(2)');assert.equal(await evaluate('window.lastNavigation.options.view'),'findings');
  await button('Open Scanner');assert.equal(await evaluate('window.lastNavigation.destination'),'physicalCount');
  await button('View Assets');assert.equal(await evaluate('window.lastNavigation.options.view'),'all');
  await click('.clerk-dashboard-helper-button');assert.equal(await evaluate('window.lastNavigation.destination'),'clerkInventorySessions');
  await button('View All Scans');assert.equal(await evaluate('window.lastNavigation.options.view'),'scanLog');
  await click('.clerk-dashboard-details-button');await until(()=>evaluate(`document.querySelector('.clerk-scan-details-dialog')?.open`),'scan detail opens');
  assert.ok(await evaluate(`document.querySelector('.clerk-scan-details-dialog').innerText.includes('TEST-1')&&document.querySelector('.clerk-scan-details-dialog').innerText.includes('Fixture scan 1')`));
  await evidence('clerk-dashboard-scan-details');await escape();await until(()=>evaluate(`!document.querySelector('dialog')`),'Escape closes detail');
  assert.ok(await evaluate(`document.activeElement===document.querySelector('.clerk-dashboard-details-button')`),'Closing details restores eye button focus');
  await click('.clerk-dashboard-recent tbody tr:nth-child(2) .clerk-dashboard-details-button');await until(()=>evaluate(`document.querySelector('dialog')?.open`),'second scan');
  assert.equal(await evaluate(`[...document.querySelectorAll('dialog dt')].find(item=>item.textContent==='Observed location').nextElementSibling.textContent`),'Not recorded','Recorded office fallback is not presented as an observed location');await button('Close');
  await click('.clerk-dashboard-work-card:nth-child(3)');await until(()=>evaluate(`document.querySelector('select[aria-label="Review status"]')?.value==='pending'&&document.querySelectorAll('.finding-property-number').length===4`),'pending review list');
  assert.equal(await evaluate('window.lastNavigation.options.sessionId'),10);
  await evaluate(`{const element=document.querySelector('input[placeholder]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,'unmatched search');element.dispatchEvent(new Event('input',{bubbles:true}));}`);await until(()=>evaluate(`document.querySelectorAll('.finding-property-number').length===0`),'previous search applied');
  await reset('recheck');await click('.clerk-dashboard-followup button');await until(()=>evaluate(`document.querySelector('select[aria-label="Review status"]')?.value==='recheck'&&document.querySelectorAll('.finding-property-number').length===1`),'recheck list');
  await reset();await setSelect('[aria-label="Inventory year"]','2025');await until(()=>evaluate(`document.querySelector('.clerk-dashboard-history-note')&&document.querySelector('.inventory-dashboard-current-panel').getAttribute('aria-busy')==='false'`),'historical inventory');
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(item=>item.textContent==='Open Scanner'||item.textContent==='Continue Inventory'||item.textContent==='Record Committee Findings')`),false);
  assert.equal(await evaluate(`window.requests.filter(item=>item.params?.mode==='monitor').at(-1).params.session_id`),9);
  await click('.clerk-dashboard-helper-button');assert.ok(await evaluate(`document.querySelector('#dashboard-helper-contributions').open`));
  await click('.clerk-dashboard-work-card:nth-child(1)');assert.equal(await evaluate('window.lastNavigation.options.year'),2025);
  await reset('paused');await button('Continue Inventory');assert.equal(await evaluate('window.lastNavigation.destination'),'clerkInventorySessions');assert.ok(await evaluate(`!!document.querySelector('.clerk-dashboard-paused')`));
  await reset('planned');assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(item=>item.textContent==='Open Scanner')`),false);await button('Open Session');assert.equal(await evaluate('window.lastNavigation.destination'),'clerkInventorySessions');
  await reset('helpers');assert.equal(await evaluate(`document.querySelector('.clerk-dashboard-helper-count').textContent`),'1','Joined helpers are deduplicated and expired access excluded');
  await evaluate(`window.failMonitor=true`);await reset();await until(()=>evaluate(`!!document.querySelector('.clerk-dashboard-error')`),'monitor error');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card strong')].map(item=>item.textContent)`),['Unavailable','Unavailable','Unavailable']);
  assert.equal(await evaluate(`document.querySelectorAll('.inventory-dashboard-progress-pair progress').length`),0,'Failure does not imply zero progress');
  assert.ok(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card')].every(item=>item.disabled)`));
  await evaluate(`window.failMonitor=false`);await button('Retry Dashboard');await ready();
  await evaluate(`window.failSessions=true`);await reset();await until(()=>evaluate(`document.querySelector('.clerk-dashboard-error')?.textContent.includes('Fixture sessions unavailable')`),'session error');
  await evaluate(`window.failSessions=false`);await button('Retry Dashboard');await ready();
  await reset('missing-summary');assert.deepEqual(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card')].map(item=>item.disabled)`),[false,true,true]);
  await reset('empty');assert.ok(await evaluate(`document.querySelector('.clerk-dashboard-recent').innerText.includes('Open the scanner to begin counting')`));
  await reset('no-session');assert.ok(await evaluate(`document.body.innerText.includes('No inventory selected')`));assert.ok(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card')].every(item=>item.disabled)`));
  await evaluate(`window.resetDashboard('loading')`);await until(()=>evaluate(`typeof window.releaseMonitor==='function'`),'loading request');assert.ok(await evaluate(`[...document.querySelectorAll('.clerk-dashboard-work-card')].every(item=>item.disabled)`));assert.ok(await evaluate(`document.querySelector('.clerk-dashboard-recent').innerText.includes('Loading recent scans')`));await evaluate(`window.releaseMonitor()`);await ready();
  await reset();await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),'Mobile page has no horizontal overflow');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.clerk-dashboard-work-grid')).gridTemplateColumns.split(' ').length`),1);
  assert.ok(await evaluate(`document.querySelector('.clerk-dashboard-recent tbody tr').getBoundingClientRect().height<100`),'Recent scan rows remain compact');
  await evidence('clerk-dashboard-mobile');await click('.clerk-dashboard-details-button');await until(()=>evaluate(`document.querySelector('dialog')?.open`),'mobile scan details');assert.ok(await evaluate(`document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth`));await evidence('clerk-dashboard-mobile-scan-details');await escape();
  assert.deepEqual(await evaluate(`window.requests.filter(item=>item.method==='post'&&item.payload.action!=='helper_session_cards')`),[]);
  assert.deepEqual(errors,[]);
  console.log('Clerk dashboard browser checks passed: distinct progress counts, three actionable cards, pending/recheck links, current/paused/planned/historical inventories, helper access count, five recent scans, details and keyboard focus, Philippine timestamps, loading/empty/error/retry states, mobile layout, and no inventory writes.');
  console.log('Screenshots: '+evidenceDirectory);
}finally{
  if(browser&&browser.exitCode===null){const exited=new Promise(resolve=>browser.once('exit',resolve));targetSession=undefined;await command('Browser.close').catch(()=>undefined);browser.stdio[3].destroy();browser.stdio[4].destroy();if(browser.exitCode===null)browser.kill();await Promise.race([exited,delay(3000)]);}await server?.close();
  assert.equal(path.dirname(path.resolve(temporary)),path.resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
