// Real screens with an isolated Axios adapter. No inventory database requests are sent.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = process.cwd();
const browserPath = process.env.CHROMIUM_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
assert.ok(browserPath, 'A local Chromium browser is required.');
const temporary = await mkdtemp(path.join(tmpdir(), 'pcpe-unserviceable-browser-'));
const profile = path.join(temporary, 'profile');
const entryPath = '/__unserviceable_list_smoke.jsx';
const entryId = path.join(root, '__unserviceable_list_smoke.jsx').replaceAll('\\', '/');
const entry = `
import React from 'react';import {createRoot} from 'react-dom/client';import axios from 'axios';
import InventoryAssetFindings from '/src/InventoryAssetFindings.jsx';import UnserviceableProperty from '/src/UnserviceableProperty.jsx';import SharedUnserviceableReports from '/src/SharedUnserviceableReports.jsx';import InspectorModule from '/src/InspectorModule.jsx';import '/src/App.css';
window.requests=[];window.entries=[];window.failStart=false;window.failList=false;window.fixtureRole='Clerk Inventory';window.linkedReports=[];window.failLinks=false;window.failDecision=false;window.failDisposalRecord=false;window.decisionStage='inspector_reviewed';
const asset={asset_id:1,property_number:'TEST-PRINTER-1',asset_name:'Printer',description:'Fixture printer',asset_image:'fixture-printer.png',asset_image_url:'/__fixture-asset-photo.svg',office_id:1,office_name:'Office A',location_id:1,condition_label:'Good',condition_rate_id:2,status_id:2,asset_value:60000,date_acquired:'2020-01-01',fund_source:'GF',fund_name:'General Fund',registration_status:'Registered',scan_count:0,history:[]};
const inspector={user_id:5,first_name:'Ana',last_name:'Inspector'};
const conditions=[{condition_rate_id:2,condition_label:'Good'},{condition_rate_id:5,condition_label:'Unserviceable'}];
const assignment=()=>({inspection_assignment_id:88,asset_id:1,assigned_to_user_id:5,inspection_scope:'Unserviceable',status:window.entries[0]?.inspection_status||'In Progress',asset_name:'Printer',property_number:asset.property_number,priority:'High'});
const previous={inspection_id:1,inspection_assignment_id:4,inspection_scope:'Asset',inspection_date:'2026-08-19',observed_condition_label:'Good',findings:'Earlier inspection found this asset serviceable.'};
const completedRecord=()=>({inspection_id:9,inspection_assignment_id:88,inspection_scope:'Unserviceable',inspection_date:'2026-11-24',findings:window.submittedInspection?.findings||'Verified damage.',unserviceable_reason:'Beyond economical repair.',observed_condition_label:'Unserviceable'});
const eligible={...asset,article_name:'Printer',quantity:1,form_type:'ppe',clerk_condition_id:5,source_type:'disposal_case',source_id:77,source_context:'legacy_inspection',source_label:'Unserviceable asset inspection',evidence_inspection_assignment_id:88,existing_inspector_id:5,remarks:'Verified damaged beyond economical repair.'};
window.completeFixtureInspection=()=>{window.entries=window.entries.map(row=>({...row,status:'decision',disposal_case_id:77,inspection_assignment_id:88,inspection_status:'Completed',can_start:false,can_continue:false,can_view_assessment:true,can_close:false,outcome:'Inspector confirmed unserviceable. Custodian decision required.'}));};
axios.defaults.adapter=async config=>{
  const payload=typeof config.data==='string'?JSON.parse(config.data):config.data;
  window.requests.push({url:config.url,method:config.method,payload,params:config.params});
  const response=data=>({data,status:200,statusText:'OK',headers:{},config});
  const fail=message=>{throw Object.assign(new Error(message),{response:{status:422,data:{message}}});};
  if(config.method==='post'){
    if(String(config.url).endsWith('/inspections')&&payload.action==='submit'){window.submittedInspection=payload;window.completeFixtureInspection();return response({message:'Inspection submitted.'});}
    if(String(config.url).endsWith('/inventory-counts')&&payload.action==='verify_disposal_case'){
      if(window.failDecision)fail('Decision could not be saved. Please retry.');
      if(payload.status==='candidate'&&!window.linkedReports.some(report=>report.key===payload.report_key))fail('The supporting report is no longer finalized.');
      window.savedDecision=payload;window.decisionStage=payload.status;
      window.entries=window.entries.map(row=>({...row,status:payload.status==='candidate'?'approved':'closed'}));
      return response({message:'Disposal decision saved.'});
    }
    if(!String(config.url).endsWith('/unserviceable-assets'))fail('Unexpected write in fixture.');
    if(payload.action==='flag'){window.entries=[{...asset,key:'flag:1',flag_id:1,source_type:'clerk_flag',source_id:null,inventory_session_name:'Inventory 2026',reported_by:'Clerk Fixture',created_at:'2026-11-24T09:00:00',status:'reported',can_start:true,can_close:true,observed_location:payload.observed_location,reason:payload.reason}];return response({flag_id:1,message:'Asset flagged. Available to inspectors.'});}
    if(payload.action==='start'){if(window.failStart)fail('Assessment temporarily unavailable. Please retry.');window.entries=window.entries.map(row=>({...row,status:'inspection',inspection_assignment_id:88,inspection_status:'In Progress',inspector_name:'Ana Inspector',can_start:false,can_continue:true}));return response({inspection_assignment_id:88,message:'Inspection started.'});}
    fail('Unexpected review action.');
  }
  if(String(config.url).endsWith('/physical-verifications'))return response({records:[{...asset,unserviceable_flag_id:window.entries.length?1:null}],conditions:[{condition_rate_id:2,condition_label:'Good'},{condition_rate_id:5,condition_label:'Unserviceable'}],schema_ready:true,session:{inventory_count_session_id:10,session_name:'Inventory 2026',inventory_year:2026,status_id:13}});
  if(String(config.url).endsWith('/unserviceable-assets')){
    if(window.failList)fail('Fixture list unavailable.');
    if(config.params?.asset_id){const record=window.entries.find(row=>row.asset_id===config.params.asset_id);const records=record.status==='decision'?[completedRecord()]:[];return response({record,history:[{flag_id:1,reason:record.reason,created_at:record.created_at,status:record.status}],inventory_findings:[],inspection_records:[...records,previous],current_assessment:record.inspection_assignment_id?{assignment_id:88,status:record.inspection_status,inspector_name:'Ana Inspector',records}:null,previous_inspections:[previous]});}
    const counts={};for(const row of window.entries)counts[row.status]=(counts[row.status]||0)+1;
    const rows=window.entries.filter(row=>(config.params?.view==='history'?['closed','disposed'].includes(row.status):!['closed','disposed'].includes(row.status))&&(!config.params?.status||config.params.status==='all'||row.status===config.params.status)&&(!config.params?.office_id||String(row.office_id)===String(config.params.office_id))&&(!config.params?.fund_source||(config.params.fund_source==='__missing__'?!row.fund_source:row.fund_source===config.params.fund_source))&&(!config.params?.search||[row.asset_name,row.property_number,row.reason,row.reported_by].join(' ').toLowerCase().includes(config.params.search.toLowerCase())));
    return response({records:rows,total:rows.length,page:1,per_page:10,counts,tabs:{active:window.entries.filter(row=>!['closed','disposed'].includes(row.status)).length,history:window.entries.filter(row=>['closed','disposed'].includes(row.status)).length},offices:[{office_id:1,office_name:'Office A'},{office_id:2,office_name:'Office B'}],funds:[...new Map(window.entries.filter(row=>row.fund_source).map(row=>[row.fund_source,{fund_code:row.fund_source,fund_name:row.fund_name}])).values()],has_missing_fund:window.entries.some(row=>!row.fund_source),schema_ready:true});
  }
  if(String(config.url).endsWith('/inspections')){
    if(config.params?.action==='detail')return response({assignment:assignment(),asset,conditions,locations:[{location_id:1,location_name:'Office A',office_name:'Office A'}],current_inspections:window.entries[0]?.status==='decision'?[completedRecord()]:[],previous_inspections:[previous],maintenance_history:[],unserviceable_flag:window.entries[0],unserviceable_observations:[]});
    if(config.params?.action==='assignments')return response({assignments:[assignment()],conditions});
    if(config.params?.action==='history')return response({records:[]});
    return response({stats:{},assigned_inspections:[assignment()],recent_inspections:[]});
  }
  if(String(config.url).endsWith('/unserviceable-reports')){
    if(config.params?.mode==='eligible')return response({rows:[eligible],automatic_groups:[]});
    if(config.params?.mode==='inspectors')return response({inspectors:[inspector]});
    if(config.params?.mode==='disposal-links'){if(window.failLinks)fail('Report check temporarily unavailable.');return response({reports:window.linkedReports});}
    return response({reports:[],defaults:{entity:'Fixture Campus',station:'Fixture Campus'},prepared_by:{user_id:2,name:'Custodian Fixture'},funds:[{fund_code:'GF',fund_name:'General Fund'}],officers:[]});
  }
  if(String(config.url).endsWith('/inventory-counts')){
    if(window.failDisposalRecord)fail('Inspection record temporarily unavailable.');
    return response({records:[{...asset,asset_description:asset.description,source_type:'disposal_case',case_source:'unserviceable_inspection',source_reference_id:88,record_key:'disposal_case:77',disposal_case_id:77,source_label:'Unserviceable Asset Inspection',disposal_verification_status:window.decisionStage,disposal_reason:'Beyond economical repair.',condition_verification_remarks:window.submittedInspection?.findings||'Verified damage.',observed_condition_label:'Unserviceable',scanned_by_name:'Ana Inspector',inspection_date:'2026-11-24T09:00:00',identity_verified:1,location_verified:1,condition_verified:1,disposal_plan:window.decisionStage==='candidate'?{method:window.savedDecision.approved_method,details:window.savedDecision.method_details,report_reference:'IRUP-TEST-41'}:null,disposal_readiness:{can_complete:false,blockers:[{code:window.decisionStage==='candidate'?'active_issuance':'missing_plan',message:window.decisionStage==='candidate'?'Receive the issued asset before recording completion.':'Record the approved method and supporting report first.'}]}}]});
  }
  if(String(config.url).endsWith('/inventory-sessions'))return response({sessions:[],current_session:null});
  return response({});
};
const summary=()=>{};
function Fixture(){
  const [page,setPage]=React.useState('inventory');const [role,setRole]=React.useState('Clerk Inventory');const [target,setTarget]=React.useState(null);const [refresh,setRefresh]=React.useState(0);
  const navigate=(destination,options={})=>{window.lastNavigation={destination,options};setTarget(destination==='reports'?options.report:options);setPage(destination==='reports'?'reports':destination==='inspectorAssigned'?'inspection':'list');};
  const selectRole=value=>{window.fixtureRole=value;setRole(value);setTarget(null);setPage('list');};
  const userInfo={user_id:role==='Property Custodian'?2:role==='Inspector'?5:4,user_type:role};
  return <><nav aria-label="Fixture screens"><button onClick={()=>{selectRole('Clerk Inventory');setPage('inventory');}}>Inventory fixture</button><button onClick={()=>selectRole('Clerk Inventory')}>Clerk fixture</button><button onClick={()=>selectRole('Inspector')}>Inspector fixture</button><button onClick={()=>selectRole('Property Custodian')}>Custodian fixture</button></nav>{page==='inventory'?<InventoryAssetFindings sessionId={10} isActive visible refreshKey={refresh} onSummary={summary} onChanged={()=>setRefresh(value=>value+1)} onNavigate={navigate}/>:page==='reports'?<SharedUnserviceableReports role={role} unified initialTarget={{...target,key:1}} onNavigate={navigate}/>:page==='inspection'?<InspectorModule userInfo={userInfo} mode="assigned" assignmentTarget={target} onNavigate={navigate}/>:<UnserviceableProperty key={role} userInfo={userInfo} navigationTarget={target} onNavigate={navigate}/>}</>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
`;
let server, browser, targetSession;
let sequence = 0;
const pending = new Map();
const errors = [];
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
async function until(check, label) { for (let attempt=0; attempt<120; attempt++) { if (await check()) return; await delay(100); } throw new Error('Timed out: '+label+'\n'+errors.join('\n')); }
function command(method, params={}) { const id=++sequence; return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Timed out: '+method));},15000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});browser.stdio[3].write(JSON.stringify({id,method,params,...(targetSession?{sessionId:targetSession}:{})})+'\0');}); }
async function evaluate(expression) { const result=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value; }
const click=selector=>evaluate(`{const element=document.querySelector(${JSON.stringify(selector)});element.focus();element.click();}`);
const viewDetails=()=>click('.ua-table button[title="View Details"]');
const button=label=>evaluate(`{const scope=[...document.querySelectorAll('dialog[open]')].at(-1)||document;const element=[...scope.querySelectorAll('button')].find(element=>element.checkVisibility()&&element.textContent.trim()===${JSON.stringify(label)});if(!element)throw Error('Missing button: '+${JSON.stringify(label)});element.focus();element.click();}`);
const set=(selector,value)=>evaluate(`{const element=document.querySelector(${JSON.stringify(selector)});const proto=element.tagName==='SELECT'?HTMLSelectElement.prototype:element.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(element,${JSON.stringify(value)});element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));}`);
const posts=()=>evaluate(`window.requests.filter(request=>request.method==='post')`);
async function evidence(name){if(!process.env.PCPE_UNSERVICEABLE_EVIDENCE_DIR)return;const capture=await command('Page.captureScreenshot',{format:'png'});await writeFile(path.join(process.env.PCPE_UNSERVICEABLE_EVIDENCE_DIR,name+'.png'),Buffer.from(capture.data,'base64'));}

try {
  server=await createServer({root,configFile:false,plugins:[{name:'unserviceable-fixture',resolveId(id){if(id===entryPath||id===entryId)return entryId;},load(id){if(id===entryId)return entry;},configureServer(vite){
    vite.middlewares.use((request,response,next)=>{
      if(['/__fixture-asset-photo.svg','/PCPE-Inventory-Management-System/uploads/asset_images/fixture-printer.png'].includes(request.url)){
        response.setHeader('Content-Type','image/svg+xml');response.end('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="260" viewBox="0 0 360 260"><rect width="360" height="260" fill="#eef3f9"/><rect x="112" y="42" width="136" height="90" rx="4" fill="white" stroke="#526378" stroke-width="6"/><rect x="65" y="98" width="230" height="98" rx="12" fill="#a7bdd4" stroke="#19375c" stroke-width="6"/><rect x="103" y="150" width="154" height="62" rx="3" fill="white" stroke="#19375c" stroke-width="5"/><circle cx="266" cy="123" r="7" fill="#10b981"/><text x="180" y="244" text-anchor="middle" font-size="17" fill="#19375c">Test asset photo</text></svg>');return;
      }
      if(['/__fixture-broken-photo.png','/PCPE-Inventory-Management-System/uploads/asset_images/fixture-broken.png'].includes(request.url)){response.setHeader('Content-Type','image/png');response.end('invalid image fixture');return;}
      next();
    });
    vite.middlewares.use('/unserviceable-smoke',async(_request,response,next)=>{try{const html=await vite.transformIndexHtml('/unserviceable-smoke','<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="'+entryPath+'"></script></body></html>');response.setHeader('Content-Type','text/html');response.end(html);}catch(error){next(error);}});
  }},react()],server:{host:'127.0.0.1',port:5225,strictPort:true},logLevel:'error'});
  await server.listen();
  browser=spawn(browserPath,['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--no-default-browser-check','--remote-debugging-pipe',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
  let protocolBuffer='';
  browser.stdio[4].setEncoding('utf8');
  browser.stdio[4].on('data',chunk=>{
    protocolBuffer+=chunk;
    let boundary;
    while((boundary=protocolBuffer.indexOf('\0'))!==-1){
      const message=JSON.parse(protocolBuffer.slice(0,boundary));protocolBuffer=protocolBuffer.slice(boundary+1);
      if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
      const promise=pending.get(message.id);if(promise){pending.delete(message.id);if(message.error)promise.reject(new Error(message.error.message));else promise.resolve(message.result);}
    }
  });
  const target=await command('Target.createTarget',{url:'about:blank'});
  const attached=await command('Target.attachToTarget',{targetId:target.targetId,flatten:true});targetSession=attached.sessionId;
  await command('Runtime.enable');await command('Page.enable');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await command('Page.navigate',{url:server.resolvedUrls.local[0]+'unserviceable-smoke'});
  await until(()=>evaluate(`document.querySelector('.inventory-findings-table')?.innerText.includes('TEST-PRINTER-1')`),'inventory asset');
  await button('Flag Unserviceable');
  await until(()=>evaluate(`document.querySelector('.unserviceable-asset-dialog')?.open`),'flag dialog');
  assert.equal(await evaluate(`document.querySelector('button[form="unserviceable-flag-form"]').disabled`),true);
  await set('#unserviceable-flag-form textarea','Damaged electronics; no longer powers on.');await click('#unserviceable-flag-form input[type="checkbox"]');
  await evidence('flag-unserviceable');await button('Flag Unserviceable');
  await until(()=>evaluate(`!document.querySelector('.unserviceable-asset-dialog')&&window.entries.length===1`),'flag saved');
  assert.equal((await posts()).length,1,'Flagging performs one write and creates no report');
  await button('View Unserviceable List');
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Awaiting Inspection')`),'clerk shared list');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('.ua-table th')].map(cell=>cell.textContent)`),['Property Number','Article','Reported Problem','Fund Source','Assigned Office','Observed Location','Flagged By','Date Flagged','Inspection Status','Action']);
  assert.equal(await evaluate(`!!document.querySelector('.ua-status-filters')`),false,'Summary cards are replaced by regular table navigation');
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(button=>button.textContent==='Start Inspection')`),false,'Clerks see progress without inspector actions');
  await evidence('clerk-unserviceable-list');
  await viewDetails();await until(()=>evaluate(`document.querySelector('.ua-current-assessment')?.innerText.includes('Awaiting inspection')`),'current assessment awaits inspection');
  assert.equal(await evaluate(`document.querySelector('.ua-current-assessment').innerText.includes('Earlier inspection')`),false,'Earlier evidence is not the current assessment');
  assert.equal(await evaluate(`document.querySelector('details.ua-history').open`),false,'Previous inspections are collapsed');
  await until(()=>evaluate(`document.querySelector('.ua-asset-header img')?.naturalWidth>0`),'saved asset photo loads');
  assert.ok(await evaluate(`document.querySelector('.ua-detail-sidebar').getBoundingClientRect().right<document.querySelector('.ua-detail-main').getBoundingClientRect().left`),'Asset card is left of the flag details and assessment');
  assert.ok(await evaluate(`document.querySelector('.ua-asset-photo').getBoundingClientRect().bottom<document.querySelector('.ua-asset-summary').getBoundingClientRect().top`),'Asset identity appears below the larger sidebar photo');
  assert.ok(await evaluate(`document.querySelector('.ua-details-dialog').clientWidth>1000`),'Desktop details use the wider reference layout');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.ua-asset-header img')).objectFit`),'contain');
  await click('.ua-asset-photo button');await until(()=>evaluate(`document.querySelector('.asset-photo-dialog')?.open`),'larger photo preview');
  await evidence('unserviceable-enlarged-asset-photo');await click('.asset-photo-dialog button[aria-label="Close photo"]');
  await until(()=>evaluate(`!document.querySelector('.asset-photo-dialog')&&document.querySelector('.unserviceable-asset-dialog')?.open`),'photo close preserves asset details');
  assert.equal(await evaluate(`document.activeElement===document.querySelector('.ua-asset-photo button')`),true,'Closing the preview restores thumbnail focus');
  await click('.ua-asset-photo button');await until(()=>evaluate(`document.querySelector('.asset-photo-dialog')?.open`),'reopen photo');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(()=>evaluate(`!document.querySelector('.asset-photo-dialog')&&document.querySelector('.unserviceable-asset-dialog')?.open`),'Escape closes only the photo preview');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:760,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate(`document.querySelector('.ua-asset-photo').getBoundingClientRect().bottom<document.querySelector('.ua-asset-summary').getBoundingClientRect().top`),'Mobile photo stacks above the identity');
  assert.ok(await evaluate(`document.querySelector('.ua-detail-sidebar').getBoundingClientRect().bottom<document.querySelector('.ua-detail-main').getBoundingClientRect().top`),'Mobile asset card stacks above the flag details');
  assert.ok(await evaluate(`document.querySelector('.ua-details-dialog').scrollWidth<=document.querySelector('.ua-details-dialog').clientWidth`),'Mobile details fit within the dialog');
  await evidence('unserviceable-mobile-asset-photo');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await evidence('flag-details-current-and-history');await button('Close');
  await evaluate(`window.entries[0].asset_image=null;window.entries[0].asset_image_url=null`);await button('Refresh');await until(()=>evaluate(`!document.querySelector('.ua-table-wrap').parentElement.getAttribute('aria-busy')||document.querySelector('.ua-table-wrap').parentElement.getAttribute('aria-busy')==='false'`),'refresh missing photo');
  await viewDetails();await until(()=>evaluate(`document.querySelector('.ua-current-assessment')&&document.querySelector('.ua-asset-photo .asset-photo-placeholder')?.textContent.includes('No asset photo available')`),'missing photo fallback');await button('Close');
  await evaluate(`window.entries[0].asset_image='fixture-broken.png';window.entries[0].asset_image_url='/__fixture-broken-photo.png'`);await viewDetails();
  await until(()=>evaluate(`document.querySelector('.ua-current-assessment')&&document.querySelector('.ua-asset-photo .asset-photo-placeholder')?.textContent.includes('No asset photo available')`),'unreadable photo fallback');await button('Close');
  await evaluate(`window.entries[0].asset_image='fixture-printer.png';window.entries[0].asset_image_url='/__fixture-asset-photo.svg'`);await viewDetails();
  await until(()=>evaluate(`document.querySelector('.ua-asset-header img')?.naturalWidth>0`),'photo recovers when the saved image changes');await button('Close');
  await button('Custodian fixture');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Awaiting Inspection')`),'custodian monitors the same flag');
  assert.equal(await evaluate(`[...document.querySelectorAll('button')].some(button=>button.textContent==='Assign Inspection'||button.textContent==='Start Inspection')`),false,'No initial custodian assignment is required');
  await evidence('custodian-unserviceable-list');
  await evaluate(`window.originalEntry=structuredClone(window.entries[0])`);
  for(const status of ['reported','inspection']){
    await evaluate(`window.entries=[{...window.originalEntry,report_id:41,report_status:${JSON.stringify(status==='reported'?'submitted':'inspection')},status:${JSON.stringify(status)},can_start:false,can_continue:${status==='inspection'},inspection_assignment_id:${status==='inspection'?'88':'null'},inspection_status:${status==='inspection'?"'In Progress'":'null'},inspector_name:${status==='inspection'?"'Ana Inspector'":'null'}}]`);
    await button('Refresh');await until(()=>evaluate(`!!document.querySelector('.ua-table button[title="View Details"]')&&document.querySelector('.ua-table')?.innerText.includes(${JSON.stringify(status==='reported'?'Awaiting Inspection':'Under Inspection')})&&document.querySelector('[aria-busy]').getAttribute('aria-busy')==='false'`),'linked assessment row: '+status);
    assert.equal(await evaluate(`document.querySelector('.ua-table').innerText.includes('Continue Assessment')`),false,'Custodians see a Details icon instead of Continue Assessment');
    assert.equal(await evaluate(`document.querySelectorAll('.ua-table tbody tr:first-child td:last-child button').length`),1,'Monitoring an asset uses one Details action');
    assert.equal(await evaluate(`document.querySelector('.ua-table button[title="View Details"]').getAttribute('aria-label')`),'View details for TEST-PRINTER-1');
    const writesBeforeAssessment=(await posts()).length;
    const reportReadsBeforeAssessment=await evaluate(`window.requests.filter(request=>request.url.endsWith('/unserviceable-reports')).length`);
    await evaluate(`window.lastNavigation=null`);await viewDetails();
    await until(()=>evaluate(`document.querySelector('.ua-current-assessment')?.innerText.includes(${JSON.stringify(status==='reported'?'Assign an inspector through the linked report':'Ana Inspector')})`),'custodian opens current linked assessment: '+status);
    assert.equal(await evaluate(`window.lastNavigation`),null,'The Details icon stays in Unserviceable Property');
    assert.ok(await evaluate(`!!document.querySelector('.ua-table')&&document.querySelector('.ua-details-dialog')?.open`),'The asset list remains open behind its assessment');
    assert.equal(await evaluate(`window.requests.filter(request=>request.url.endsWith('/unserviceable-reports')).length`),reportReadsBeforeAssessment,'Opening an assessment does not fetch reports');
    assert.equal((await posts()).length,writesBeforeAssessment,'Opening an assessment does not create a report or inspection');
    assert.equal(await evaluate(`document.querySelector('.ua-current-assessment').innerText.includes('Earlier inspection')`),false,'Linked assessments keep earlier evidence in history');
    assert.ok(await evaluate(`[...document.querySelectorAll('.ua-details-dialog button')].some(button=>button.textContent==='View Linked Report'&&!button.disabled)`),'The linked report remains an explicit separate action');
    await evidence('custodian-linked-assessment-'+status);await button('Close');
    assert.equal(await evaluate(`document.activeElement===document.querySelector('.ua-table button[title="View Details"]')`),true,'Closing details restores focus to the eye icon');
  }
  await evidence('custodian-details-icon');
  await viewDetails();await until(()=>evaluate(`document.querySelector('.ua-current-assessment')?.innerText.includes('Ana Inspector')`),'reopen linked assessment');
  await button('View Linked Report');await until(()=>evaluate(`window.lastNavigation?.destination==='reports'&&!!document.querySelector('.unserviceable-reports')`),'explicit linked report navigation');
  assert.deepEqual(await evaluate('window.lastNavigation.options.report'),{reportId:41});
  assert.equal(await evaluate(`!!document.querySelector('.ua-details-dialog')`),false,'Explicit report navigation closes the asset assessment');
  await button('Inspector fixture');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Continue Inspection')`),'assigned inspector continues linked assessment');
  await button('Continue Inspection');await until(()=>evaluate(`!!document.querySelector('#inspector-inspection-form')`),'linked assessment opens the inspector form');
  assert.equal(await evaluate('window.lastNavigation.options.assignmentId'),88);
  await button('Close');
  await evaluate(`window.entries=[window.originalEntry]`);
  await button('Inspector fixture');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Start Inspection')`),'flag immediately enters the inspector queue');
  await evidence('inspector-unserviceable-queue');await viewDetails();
  await until(()=>evaluate(`document.querySelector('.unserviceable-asset-dialog')?.open`),'inspector sees the flag context');
  await evaluate('window.failStart=true');await button('Start Inspection');
  await until(()=>evaluate(`document.querySelector('.unserviceable-asset-dialog .ua-error')?.innerText.includes('temporarily unavailable')`),'claim error');
  assert.ok(await evaluate(`document.querySelector('.unserviceable-asset-dialog').innerText.includes('Damaged electronics')`),'Failed claims retain the flag details');
  await evaluate('window.failStart=false');await button('Start Inspection');
  await until(()=>evaluate(`!!document.querySelector('#inspector-inspection-form')`),'claimed assessment opens the actual inspection form');
  assert.equal(await evaluate('window.lastNavigation.options.assignmentId'),88);
  assert.equal((await posts()).filter(request=>request.url.endsWith('/unserviceable-reports')).length,0,'Inspection starts without preparing a report');
  await set('#inspector-inspection-form select','5');await set('#inspection-observed-location','1');
  await evaluate(`document.querySelectorAll('#inspector-inspection-form input[type="checkbox"]').forEach(element=>element.click())`);
  await set('#inspection-unserviceable-reason','Broken electronics beyond economical repair.');await set('#inspector-inspection-form textarea[rows="4"]','Physical assessment confirms unserviceable damage.');
  await evidence('inspector-direct-assessment');
  await evaluate(`document.querySelector('#inspector-inspection-form').requestSubmit()`);
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('For Custodian Decision')`),'completed assessment returns to the flagged list');
  assert.equal(await evaluate('window.submittedInspection.inspection_assignment_id'),88);
  assert.equal(await evaluate('window.submittedInspection.observed_condition_rate_id'),5);
  await button('Custodian fixture');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Review Decision')`),'custodian acts after inspection');
  await set('.ua-search input','TEST-PRINTER-1');await until(()=>evaluate(`document.querySelector('[aria-busy]').getAttribute('aria-busy')==='false'&&document.querySelectorAll('.ua-table tbody tr').length===1`),'filtered decision list');
  await evaluate(`window.decisionEntries=structuredClone(window.entries);window.decisionList=document.querySelector('.ua-table');document.querySelector('.ua-table-wrap').scrollLeft=9999;window.decisionScroll=document.querySelector('.ua-table-wrap').scrollLeft;window.failDisposalRecord=true`);
  await button('Review Decision');
  await until(()=>evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Inspection record temporarily unavailable')`),'decision record error is recoverable');
  assert.equal(await evaluate(`document.querySelector('.ua-table')===window.decisionList&&!document.querySelector('.disposal-page')`),true,'Decision loading keeps the original list without mounting the old disposal page');
  await evaluate(`window.failDisposalRecord=false`);await button('Retry');
  await until(()=>evaluate(`document.querySelector('.disposal-decision-dialog[open]')?.innerText.includes('Approval blocked: finalized supporting report required')`),'focused decision and report prerequisite open');
  assert.ok(await evaluate(`document.querySelector('.disposal-decision-evidence').innerText.includes('Physical assessment confirms unserviceable damage.')&&document.querySelector('.disposal-decision-dialog').innerText.includes('TEST-PRINTER-1')`),'Decision shows the selected asset and current inspector findings');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-dialog > footer .ua-primary').disabled`),true,'Missing finalized evidence blocks approval before the approval form opens');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-history').open`),false,'Custody and record history start collapsed');
  await until(()=>evaluate(`document.querySelector('.disposal-decision-dialog .ua-asset-photo img')?.naturalWidth>0`),'decision uses the saved asset photo');
  assert.ok(await evaluate(`document.querySelector('.disposal-decision-dialog').clientWidth>1000`),'Decision uses the same wide layout as asset details');
  await evidence('review-decision-desktop-blocked');
  await click('.disposal-decision-dialog .ua-asset-photo button');await until(()=>evaluate(`document.querySelector('.asset-photo-dialog')?.open`),'decision photo preview');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(()=>evaluate(`!document.querySelector('.asset-photo-dialog')&&document.querySelector('.disposal-decision-dialog')?.open`),'Escape closes the photo without closing the decision');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:760,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate(`document.querySelector('.disposal-decision-dialog').scrollWidth<=document.querySelector('.disposal-decision-dialog').clientWidth`),'Decision fits a narrow viewport');
  assert.ok(await evaluate(`document.querySelector('.disposal-decision-dialog .ua-detail-sidebar').getBoundingClientRect().bottom<document.querySelector('.disposal-decision-dialog .ua-detail-main').getBoundingClientRect().top`),'Decision stacks the asset above the findings on mobile');
  assert.ok(await evaluate(`document.querySelector('.disposal-decision-dialog > footer').getBoundingClientRect().bottom<=760`),'Decision actions stay visible on mobile');
  await evidence('review-decision-mobile');await command('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await command('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await until(()=>evaluate(`!document.querySelector('dialog[open]')&&!!document.querySelector('.ua-table')`),'Escape returns directly to the asset list');
  assert.equal(await evaluate(`document.querySelector('.ua-table')===window.decisionList&&document.querySelector('.ua-search input').value==='TEST-PRINTER-1'&&document.querySelector('.ua-table-wrap').scrollLeft===window.decisionScroll`),true,'Closing preserves the list, filter and horizontal position');
  assert.equal(await evaluate(`document.activeElement.textContent.trim()`),'Review Decision','Closing returns focus to the selected row');
  await evaluate(`window.failLinks=true`);await button('Review Decision');
  await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Report check temporarily unavailable')`),'failed report checks keep approval unavailable');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-dialog > footer .ua-primary').disabled`),true);
  await evaluate(`window.failLinks=false`);await button('Retry Report Check');
  await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Approval blocked: finalized supporting report required')`),'report retry recovers');
  await button('Reject Disposal');await until(()=>evaluate(`document.querySelector('.disposal-decision-confirmation')?.open`),'rejection confirmation');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-confirmation button[type="submit"]').disabled`),true,'Rejection requires decision remarks');
  await set('.disposal-decision-confirmation textarea[rows="3"]','Repair assessment is required before deciding on disposal.');
  await evaluate(`window.failDecision=true`);await button('Reject Disposal - Repair Assessment');
  await until(()=>evaluate(`document.querySelector('.disposal-decision-confirmation .ua-error')?.innerText.includes('Decision could not be saved')`),'failed decision preserves the editable confirmation');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-confirmation textarea[rows="3"]').value`),'Repair assessment is required before deciding on disposal.');
  await evaluate(`window.failDecision=false`);await button('Reject Disposal - Repair Assessment');
  await until(()=>evaluate(`!document.querySelector('dialog[open]')&&document.querySelector('.ua-notice')?.innerText.includes('Disposal decision saved')`),'rejection saves and closes directly to the shared list');
  assert.equal(await evaluate(`window.savedDecision.disposal_case_id`),77);assert.equal(await evaluate(`window.savedDecision.status`),'not_candidate','A report is not required to reject disposal');
  await evaluate(`window.entries=structuredClone(window.decisionEntries);window.decisionStage='inspector_reviewed'`);await button('Refresh');
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Review Decision')&&document.querySelector('[aria-busy]').getAttribute('aria-busy')==='false'`),'restore inspected decision fixture');
  await button('Review Decision');await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Approval blocked: finalized supporting report required')`),'missing-report guidance');
  await button('Prepare Supporting Report');await until(()=>evaluate(`document.querySelector('.report-preparation')?.innerText.includes('TEST-PRINTER-1')`),'decision prerequisite opens preparation for this asset');
  assert.deepEqual(await evaluate('window.lastNavigation.options.report.assetIds'),[1]);
  assert.equal(await evaluate(`!!document.querySelector('.disposal-decision-dialog')`),false,'Report navigation closes the decision dialog');
  await button('Close');await button('Custodian fixture');
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Review Decision')`),'return to decision list');
  await evaluate(`window.linkedReports=[{key:'unserviceable_reports:41',report_number:'IRUP-TEST-41',version:1,snapshot:{id:41}}]`);
  await button('Review Decision');await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Ready to record disposal approval')`),'finalized source-matched report enables approval');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-dialog > footer .ua-primary').disabled`),false);
  await evidence('review-decision-desktop-ready');
  await button('View Linked Report');await until(()=>evaluate(`window.lastNavigation?.destination==='reports'&&!!document.querySelector('.unserviceable-reports')`),'decision opens its linked finalized report');
  assert.deepEqual(await evaluate('window.lastNavigation.options.report'),{reportId:41});
  await button('Custodian fixture');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Review Decision')`),'return from linked report');
  await button('Review Decision');await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Ready to record disposal approval')`),'recheck linked report');
  await evaluate(`window.linkedReports=[]`);await button('Record Disposal Approval');
  await until(()=>evaluate(`document.querySelector('.disposal-decision-confirmation')?.innerText.includes('A finalized supporting report is needed before approval')`),'approval form rechecks a report that changed after review');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-confirmation button[type="submit"]').disabled`),true);
  await button('Cancel');await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Approval blocked: finalized supporting report required')`),'cancel refreshes stale approval readiness');
  await evaluate(`window.linkedReports=[{key:'unserviceable_reports:41',report_number:'IRUP-TEST-41',version:1,snapshot:{id:41}}]`);await button('Refresh Requirements');
  await until(()=>evaluate(`document.querySelector('#disposal-approval-status')?.innerText.includes('Ready to record disposal approval')`),'report becomes eligible again');
  await button('Record Disposal Approval');await until(()=>evaluate(`document.querySelector('.disposal-decision-confirmation .unserviceable-fields select')?.value==='unserviceable_reports:41'`),'supporting report is carried into approval');
  await set('.disposal-decision-confirmation .unserviceable-fields label:nth-of-type(2) select','Transfer');await set('.disposal-decision-confirmation textarea[rows="3"]','Reviewed the inspector findings and approved external transfer.');
  assert.equal(await evaluate(`document.querySelector('.disposal-decision-confirmation button[type="submit"]').disabled`),true,'External transfer needs a receiving entity');
  await set('.disposal-decision-confirmation .unserviceable-fields textarea','Receiving external institution');await button('Save Disposal Approval');
  await until(()=>evaluate(`!document.querySelector('dialog[open]')&&document.querySelector('.ua-table')?.innerText.includes('Record Disposal')`),'approval returns to the same asset list');
  assert.equal(await evaluate('window.savedDecision.status'),'candidate');assert.equal(await evaluate('window.savedDecision.report_key'),'unserviceable_reports:41');assert.equal(await evaluate('window.savedDecision.approved_method'),'Transfer');assert.equal(await evaluate('window.savedDecision.method_details'),'Receiving external institution');
  await button('Record Disposal');await until(()=>evaluate(`document.querySelector('.disposal-decision-dialog')?.innerText.includes('Receive the issued asset before recording completion')`),'completion requirements remain separate from approval');
  assert.equal(await evaluate(`[...document.querySelectorAll('.disposal-decision-dialog > footer button')].find(button=>button.textContent==='Record Completed Disposal').disabled`),true,'Approval alone cannot archive the asset');
  await button('Close');
  await evaluate(`window.entries=structuredClone(window.decisionEntries);window.decisionStage='inspector_reviewed';window.linkedReports=[]`);await button('Refresh');
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('Review Decision')&&document.querySelector('[aria-busy]').getAttribute('aria-busy')==='false'`),'restore report selection fixture');
  await click('.ua-table input[type="checkbox"]');await button('Prepare Report (1)');
  await until(()=>evaluate(`document.querySelector('.report-preparation')?.innerText.includes('TEST-PRINTER-1')`),'selected asset opens report preparation');
  assert.equal(await evaluate(`document.querySelector('.preparation-asset-table input[type="checkbox"]').checked`),true,'Selected asset is carried into the report');
  assert.deepEqual(await evaluate('window.lastNavigation.options.report.assetIds'),[1]);
  await evidence('selected-assets-report');
  await button('Close');await button('Custodian fixture');
  await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-PRINTER-1')`),'return to list');
  await set('select[aria-label="Office"]','2');await until(()=>evaluate(`document.querySelector('.ua-empty h2')?.innerText==='No matching unserviceable assets'`),'office filter');
  await button('Reset Filters');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-PRINTER-1')`),'reset filters');
  await evaluate(`window.entries.push({...window.entries[0],asset_id:3,property_number:'TEST-STF',fund_source:'STF',fund_name:'Special Trust Fund'},{...window.entries[0],asset_id:4,property_number:'TEST-NO-FUND',fund_source:null,fund_name:null})`);await button('Refresh');
  await until(()=>evaluate(`document.querySelector('select[aria-label="Fund source"] option[value="STF"]')!==null`),'registered fund choices');
  await set('select[aria-label="Fund source"]','STF');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-STF')&&!document.querySelector('.ua-table').innerText.includes('TEST-PRINTER-1')`),'fund filter');
  assert.equal(await evaluate(`document.querySelector('.ua-fund').textContent`),'Special Trust Fund (STF)');
  await set('select[aria-label="Fund source"]','__missing__');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-NO-FUND')`),'missing fund filter');
  assert.equal(await evaluate(`document.querySelector('.ua-fund').textContent`),'Not recorded');
  await set('select[aria-label="Fund source"]','GF');await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-PRINTER-1')`),'general fund filter');
  await button('Reset Filters');await until(()=>evaluate(`document.querySelector('select[aria-label="Fund source"]').value===''&&document.querySelectorAll('.ua-table tbody tr').length===3`),'reset fund filter');
  await evaluate(`window.entries=window.entries.filter(row=>row.asset_id===1)`);await button('Refresh');await until(()=>evaluate(`document.querySelectorAll('.ua-table tbody tr').length===1`),'restore primary list');
  await evaluate(`window.entries.push({...window.entries[0],asset_id:2,property_number:'HISTORY-2',status:'closed',can_start:false,can_continue:false,can_view_assessment:false})`);await button('Refresh');
  await until(()=>evaluate(`document.querySelectorAll('.ua-view-tabs button span')[1]?.textContent==='1'`),'history count');
  await evaluate(`document.querySelectorAll('.ua-view-tabs button')[1].click()`);await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('HISTORY-2')`),'history tab');
  assert.equal(await evaluate(`document.querySelector('.ua-table').innerText.includes('TEST-PRINTER-1')`),false);
  await evaluate(`document.querySelectorAll('.ua-view-tabs button')[0].click()`);await until(()=>evaluate(`document.querySelector('.ua-table')?.innerText.includes('TEST-PRINTER-1')`),'active tab');
  await command('Emulation.setDeviceMetricsOverride',{width:390,height:760,deviceScaleFactor:1,mobile:true});
  assert.ok(await evaluate(`document.querySelector('.unserviceable-assets-page').scrollWidth<=document.querySelector('.unserviceable-assets-page').clientWidth`),'List fits mobile');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.ua-table')).display`),'table','Mobile retains a regular horizontally scrollable table');
  await evidence('unserviceable-list-mobile');
  await set('.ua-search input','no-matching-asset');await until(()=>evaluate(`document.querySelector('.ua-empty h2')?.innerText==='No matching unserviceable assets'`),'search empty state');
  await set('.ua-search input','');await until(()=>evaluate(`!!document.querySelector('.ua-table')`),'clear search');
  await evaluate('window.failList=true');await button('Refresh');await until(()=>evaluate(`document.querySelector('.ua-error')?.innerText.includes('Fixture list unavailable')`),'list refresh error');
  assert.ok(await evaluate(`!!document.querySelector('.ua-table')`),'Refresh failure retains known records');
  await evaluate('window.failList=false');await button('Try again');await until(()=>evaluate(`!document.querySelector('.ua-error')`),'retry recovers');
  assert.deepEqual(errors,[]);
  console.log('Unserviceable list browser checks passed: focused decision dialog over the original filtered list, preserved scroll/focus, inspection evidence and asset photo, collapsed custody history, mobile layout with fixed actions, record/report retry, finalized report requirements, rejection and approval validation/submission, stale report recheck, linked report/preparation navigation, separate completion blockers, Details icons, inspector continuation/submission, active/history tabs, office/fund/search filters, photo previews/fallbacks, and list error recovery.');
} finally {
  if(browser&&browser.exitCode===null){const exited=new Promise(resolve=>browser.once('exit',resolve));targetSession=undefined;await command('Browser.close').catch(()=>undefined);browser.stdio[3].destroy();browser.stdio[4].destroy();if(browser.exitCode===null)browser.kill();await Promise.race([exited,delay(3000)]);}await server?.close();
  assert.equal(path.dirname(path.resolve(temporary)),path.resolve(tmpdir()));await rm(temporary,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
