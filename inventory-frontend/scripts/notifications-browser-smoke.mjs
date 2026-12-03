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
const temporary = await mkdtemp(path.join(tmpdir(), 'pcpe-notifications-'));
const evidenceDirectory = process.env.PCPE_NOTIFICATION_EVIDENCE_DIR || temporary;
await mkdir(evidenceDirectory, { recursive: true });
const entryPath = '/__notifications_smoke.jsx';
const entryId = path.join(root, '__notifications_smoke.jsx').replaceAll('\\', '/');
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';import axios from 'axios';import '/src/index.css';import App from '/src/App.jsx';
const userId=Number(new URLSearchParams(location.search).get('user')||4);
const role=new URLSearchParams(location.search).get('role')||'Clerk Inventory';
const user={user_id:userId,first_name:'Carla',last_name:'Inventory',username:'clerk'+userId,user_type:role,disabled_pages:[],profile_picture:null};
window.requests=[];window.failNotifications=false;window.failRead=false;window.readDelay=0;window.loggedIn=true;window.reloads=[];
const nativeInterval=window.setInterval.bind(window);window.setInterval=(fn,ms,...args)=>{if(ms===60000)window.reloads.push(fn);return nativeInterval(fn,ms,...args);};window.refreshNotices=()=>window.reloads.forEach(fn=>fn());
const inventory={inventory_count_session_id:10,inventory_year:2026,scope_type:'all',status_id:13,session_name:'Inventory 2026',started_at:'2026-12-01 01:00:00'};
window.findings=Array.from({length:12},(_,i)=>({inventory_count_id:i+1,inventory_count_session_id:10,asset_id:i+1,asset_name:'Laptop',property_number:'TEST-'+(i+1),scanned_by_name:'Carla Inventory',scanned_by_user_id:userId,scanned_at:'2026-12-01 02:'+String(i).padStart(2,'0')+':00',updated_at:'2026-12-01 02:'+String(i).padStart(2,'0')+':00',is_condition_match:0,is_location_match:1,is_duplicate:0,scan_status_label:'Condition Mismatch',discrepancy_status:i===0?'recheck':i===11?'confirmed':'pending',observed_condition_label:'Poor',recorded_condition_label:'Good',expected_location_name:'Office A',scanned_location_text:'Office A',scanned_location_name:'Office A',remarks:'Scan evidence '+(i+1),discrepancy_remarks:i===0?'Verify the condition again.':''}));
axios.defaults.adapter=async config=>{
 const url=new URL(config.url,location.origin);const payload=typeof config.data==='string'?JSON.parse(config.data):config.data;window.requests.push({url:config.url,params:config.params,method:config.method,payload});
 const response=data=>({data,status:200,statusText:'OK',headers:{},config});const fail=message=>{throw Object.assign(new Error(message),{response:{status:503,data:{message}}});};
 if(url.pathname.endsWith('/notification-read-state')){
   if(window.failRead)fail('Read status temporarily unavailable.');if(window.readDelay)await new Promise(resolve=>setTimeout(resolve,window.readDelay));
   const result=await fetch('/__notification_read_fixture?user='+userId,{method:config.method.toUpperCase(),headers:{'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})});return response(await result.json());
 }
 if(config.method==='post'){
   if(url.pathname.endsWith('/inventory-sessions')&&payload.action==='helper_session_cards')return response({sessions:[]});
   if(url.pathname.endsWith('/auth')&&payload.action==='logout'){window.loggedIn=false;return response({success:true});}
   throw Error('Unexpected inventory write: '+JSON.stringify(payload));
 }
 if(url.pathname.endsWith('/auth'))return response({authenticated:window.loggedIn,user});
 if(url.pathname.endsWith('/settings'))return response(user);
 if(url.pathname.endsWith('/inventory-sessions'))return response(config.params?.mode==='monitor'?{selected_session:inventory,current_session:inventory,latest_scans:window.findings.slice(0,5),stats:{target_assets:80,unique_scanned_assets:8,remaining_assets:72,completion_percent:10},verification_summary:{total:80,completed:1,remaining:79,pending:79,recheck:0,found:1,not_found:0},review_summary:{pending:10,recheck:1,reviewed:1},helper_activity:[]}:{inventory_year:2026,current_session:inventory,sessions:[inventory]});
 if(url.pathname.endsWith('/inventory-counts')){if(window.failNotifications)fail('Finding list unavailable.');return response(config.params?.view==='version'?{version:{total_scans:12}}:{records:window.findings});}
 return response({assets:[],users:[],roles:[],classifications:[],categories:[],articles:[],locations:[],offices:[],suppliers:[],fund_sources:[],unit_measures:[],deliveries:[],maintenance_logs:[],transfer_requests:[],notifications:[],sessions:[],records:[],data:[],assignments:[],inspections:[],inspectors:[],rows:[],technicians:[],reports:[],reviews:[],versions:[],issued:[],available:[],end_users:[],condition_rates:[],replacement_rules:[],near_eol_assets:[],recent_activity:[],recent_scans:[],stats:{},summary:{},parameters:{warning_threshold_percent:80,repair_window_months:12,frequent_repair_threshold:3}});
};
createRoot(document.getElementById('root')).render(<App/>);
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
async function evidence(name){const capture=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(path.join(evidenceDirectory,name+'.png'),Buffer.from(capture.data,'base64'));}
async function escape(){await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});}

const receipts=new Map();
const metrics={reads:0,writes:0};
const originPath='notifications-smoke';
async function device(user=4,role='Clerk Inventory'){
 targetSession=undefined;const context=await command('Target.createBrowserContext');const target=await command('Target.createTarget',{url:'about:blank',browserContextId:context.browserContextId});targetSession=(await command('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 await command('Runtime.enable');await command('Page.enable');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await command('Page.navigate',{url:server.resolvedUrls.local[0]+originPath+'?user='+user+'&role='+encodeURIComponent(role)});
 await until(()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')?.includes('13 unread')`),'device notification count');return targetSession;
}
const count=()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')`);
const openList=async()=>{await click('.page-account-bell');await button('View all notifications');await until(()=>evaluate(`document.querySelectorAll('.inventory-notification-row').length===13`),'full shared list');};
try{
 server=await createServer({root,configFile:false,plugins:[{name:'notification-fixture',resolveId(id){if(id===entryPath||id===entryId)return entryId;},load(id){if(id===entryId)return entry;},configureServer(vite){
  vite.middlewares.use('/__notification_read_fixture',(request,response)=>{const user=Number(new URL(request.url,'http://fixture').searchParams.get('user'));const current=receipts.get(user)||new Set();const send=()=>{response.setHeader('Content-Type','application/json');response.end(JSON.stringify({read_ids:[...current]}));};if(request.method==='POST'){let data='';request.on('data',chunk=>{data+=chunk;});request.on('end',()=>{for(const id of JSON.parse(data).ids)current.add(id);receipts.set(user,current);metrics.writes++;send();});}else{metrics.reads++;send();}});
  vite.middlewares.use('/'+originPath,async(_request,response,next)=>{try{const html=await vite.transformIndexHtml('/'+originPath,'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="'+entryPath+'"></script></body></html>');response.setHeader('Content-Type','text/html');response.end(html);}catch(error){next(error);}});
 }},react()],server:{host:'127.0.0.1',port:5229,strictPort:true},logLevel:'error'});await server.listen();
 browser=spawn(browserPath,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-pipe','--user-data-dir='+path.join(temporary,'profile'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
 let protocolBuffer='';browser.stdio[4].setEncoding('utf8');browser.stdio[4].on('data',chunk=>{protocolBuffer+=chunk;let boundary;while((boundary=protocolBuffer.indexOf('\0'))!==-1){const message=JSON.parse(protocolBuffer.slice(0,boundary));protocolBuffer=protocolBuffer.slice(boundary+1);if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);const promise=pending.get(message.id);if(promise){pending.delete(message.id);if(message.error)promise.reject(Error(message.error.message));else promise.resolve(message.result);}}});
 const target=await command('Target.createTarget',{url:'about:blank'});targetSession=(await command('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 await command('Runtime.enable');await command('Page.enable');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await command('Page.navigate',{url:server.resolvedUrls.local[0]+originPath});
 await until(()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')?.includes('13 unread')`),'full count beyond five');const primary=targetSession;
 await click('.page-account-bell');assert.equal(await evaluate(`document.querySelectorAll('.page-account-notification').length`),5);assert.ok(await evaluate(`document.querySelector('.page-account-view-all').getBoundingClientRect().bottom<=document.querySelector('.page-account-popover').getBoundingClientRect().bottom`),'View all remains visible without scrolling');
 assert.ok(await evaluate(`document.querySelector('.page-account-notification').innerText.includes('Recheck requested')`),'Recheck is prioritized');await evidence('notification-dropdown-desktop');
 await escape();assert.ok(await evaluate(`!document.querySelector('.page-account-popover')&&document.activeElement===document.querySelector('.page-account-bell')`),'Escape restores bell focus');
 await openList();assert.ok((await count()).includes('13 unread'));await evidence('notifications-all-desktop');
 assert.equal(await evaluate(`document.querySelector('.inventory-notification-row').innerText.includes('Recheck requested')`),true);
 await click('.inventory-notification-row');await until(()=>evaluate(`document.querySelector('.finding-dialog')?.innerText.includes('TEST-1')`),'exact finding opens');assert.equal(await evaluate(`window.findings[0].discrepancy_status`),'recheck','Reading does not complete the finding');await until(()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')?.includes('12 unread')`),'one read');await evidence('notification-exact-finding');await escape();
 // A second isolated browser profile has no copied local storage, but sees the account receipt.
 targetSession=undefined;const context=await command('Target.createBrowserContext');const second=await command('Target.createTarget',{url:'about:blank',browserContextId:context.browserContextId});targetSession=(await command('Target.attachToTarget',{targetId:second.targetId,flatten:true})).sessionId;await command('Runtime.enable');await command('Page.enable');await command('Page.navigate',{url:server.resolvedUrls.local[0]+originPath});
 await until(()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')?.includes('12 unread')`),'read persists on a different profile');
 await device(5);assert.equal(receipts.has(5),false,'Another account does not inherit receipts');
 targetSession=primary;await click('.page-account-bell');await button('Mark all as read');await until(()=>evaluate(`!document.querySelector('.page-account-unread')`),'mark all includes hidden notifications');assert.equal(receipts.get(4).size,13);await escape();
 await evaluate(`window.findings[0]={...window.findings[0],discrepancy_status:'confirmed',discrepancy_remarks:'Condition verified.',updated_at:'2026-12-01 04:00:00'};window.refreshNotices()`);
 await until(()=>evaluate(`document.querySelector('.page-account-bell')?.getAttribute('aria-label')?.includes('1 unread')`),'meaningful later update is unread');
 await openList();assert.ok(await evaluate(`document.querySelector('.inventory-notification-row').innerText.includes('Finding verified')`));
 await evaluate(`window.failNotifications=true;window.refreshNotices()`);await until(()=>evaluate(`document.querySelector('.inventory-notification-error')?.innerText.includes('could not refresh')`),'refresh failure');assert.equal(await evaluate(`document.querySelectorAll('.inventory-notification-row').length`),13,'Existing feed survives a failed refresh');assert.equal(await evaluate(`document.body.innerText.includes('No notifications yet.')`),false);
 await evaluate('window.failNotifications=false');await button('Retry');await until(()=>evaluate(`!document.querySelector('.inventory-notification-error')`),'refresh recovery');
 await evaluate(`window.readDelay=250;window.refreshNotices()`);await delay(50);await evaluate(`window.failRead=true`);await button('Mark all as read');await until(()=>evaluate(`document.querySelector('.inventory-notification-error')?.innerText.includes('saved on this device')`),'failed account write has local fallback');assert.ok((await count()).includes('0 unread'));
 await delay(350);assert.ok(await evaluate(`!!document.querySelector('.inventory-notification-error')`),'An older in-flight refresh cannot falsely clear unsynchronized read status');
 await evaluate(`window.failRead=false;window.readDelay=0`);await button('Retry');await until(()=>evaluate(`!document.querySelector('.inventory-notification-error')`),'read synchronization retry');assert.equal(receipts.get(4).size,14);
 await evaluate(`window.findings=window.findings.filter(row=>row.inventory_count_id!==2)`);await evaluate(`{const item=[...document.querySelectorAll('.inventory-notification-row')].find(item=>item.innerText.includes('TEST-2 ·'));item.click();}`);
 await until(()=>evaluate(`document.body.innerText.includes('This finding is no longer available')`),'missing exact target');assert.equal(await evaluate(`!!document.querySelector('.finding-dialog')`),false);
 // Revisit notifications through the bell; a new target must not reopen the old finding.
 await click('.page-account-bell');await button('View all notifications');await evaluate(`window.failNotifications=true`);await evaluate(`{const item=[...document.querySelectorAll('.inventory-notification-row')].find(item=>item.innerText.includes('TEST-3 ·'));item.click();}`);await until(()=>evaluate(`document.body.innerText.includes('This finding could not load')`),'target error');await evaluate(`window.failNotifications=false`);await button('Retry finding');await until(()=>evaluate(`document.querySelector('.finding-dialog')?.innerText.includes('TEST-3')`),'target retry selects requested finding');await escape();
 await command('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await until(()=>evaluate(`document.querySelector('.sidebar').getBoundingClientRect().right<=1`),'mobile navigation closed');await click('.page-account-bell');
 assert.ok(await evaluate(`{const box=document.querySelector('.page-account-popover').getBoundingClientRect();box.left>=0&&box.right<=innerWidth}`),'Mobile dropdown fits the viewport');await evidence('notification-dropdown-mobile');await button('View all notifications');
 assert.ok(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),'Mobile list fits');await evidence('notifications-all-mobile');
 assert.deepEqual(await evaluate(`window.requests.filter(item=>item.method==='post'&&!item.url.endsWith('/notification-read-state')&&item.payload?.action!=='helper_session_cards')`),[],'No inventory state writes');
 assert.deepEqual(errors,[]);
 console.log('Notification browser checks passed: full unread count, five-item preview, one shared feed, priority, exact finding navigation, read/completion separation, independent-profile persistence, user isolation, mark all including hidden rows, updated-event unread state, refresh retention/retry, local read fallback/sync retry, stale target/error recovery, keyboard focus and mobile layouts.');console.log('Screenshots: '+evidenceDirectory);
}finally{
 if(browser&&browser.exitCode===null){const exited=new Promise(resolve=>browser.once('exit',resolve));targetSession=undefined;await command('Browser.close').catch(()=>undefined);browser.stdio[3].destroy();browser.stdio[4].destroy();if(browser.exitCode===null)browser.kill();await Promise.race([exited,delay(3000)]);}await server?.close();
 assert.equal(path.dirname(path.resolve(temporary)),path.resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
