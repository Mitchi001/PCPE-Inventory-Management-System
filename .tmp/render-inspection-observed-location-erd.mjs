import http from 'node:http';
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const root='C:/xampp/htdocs/PCPE-Inventory-Management-System/docs';
const lib='C:/Users/datah/.vscode/extensions/openai.chatgpt-26.1007.21434-win32-x64/webview/assets';
const files=['e-inspection','complete'];
const index=`<!doctype html><meta charset="utf-8"><body><script type="module">try {const {default:mm}=await import('/lib/mermaid.core-2bb0614a5c95.js');mm.initialize({startOnLoad:false,securityLevel:'strict',maxTextSize:200000,theme:'default',er:{useMaxWidth:false}});window.mm=mm;}catch(e){window.renderError=String(e.stack||e)}</script>`;
const server=http.createServer(async(req,res)=>{try{if(req.url==='/'){res.setHeader('Content-Type','text/html');res.end(index);return;}if(!req.url.startsWith('/lib/')){res.writeHead(404).end();return;}const file=path.resolve(lib,decodeURIComponent(req.url.slice(5)));if(!file.startsWith(path.resolve(lib)+path.sep))throw Error('Invalid path');res.setHeader('Content-Type','application/javascript');res.end(await readFile(file));}catch(e){res.writeHead(404).end(String(e));}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://127.0.0.1:${server.address().port}/`;
const profile=await mkdtemp('C:/xampp/htdocs/PCPE-Inventory-Management-System/.tmp/inspection-observed-location-erd-profile-');
const chrome=['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
let browser,socket;let sequence=0;const pending=new Map();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function command(method,params={}){const id=++sequence;return new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{pending.delete(id);reject(Error('Timeout '+method));},55000);pending.set(id,{resolve:x=>{clearTimeout(timeout);resolve(x)},reject:e=>{clearTimeout(timeout);reject(e)}});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const r=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
try{
 browser=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=19257','--user-data-dir='+profile,url],{windowsHide:true,stdio:'ignore'});
 let pages;for(let i=0;i<100;i++){try{pages=await(await fetch('http://127.0.0.1:19257/json')).json();if(pages.some(x=>x.type==='page'))break;}catch{}await delay(100);}
 const target=pages.find(x=>x.type==='page');socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));socket.addEventListener('message',e=>{const r=JSON.parse(e.data);const p=pending.get(r.id);if(p){pending.delete(r.id);if(r.error)p.reject(Error(JSON.stringify(r.error)));else p.resolve(r.result);}});
 for(let i=0;i<100;i++){const state=await evaluate('({ready:!!window.mm,error:window.renderError})');if(state.error)throw Error(state.error);if(state.ready)break;await delay(100);}
 if(!await evaluate('!!window.mm'))throw Error('Mermaid failed to initialize');
 await mkdir(root+'/erd/rendered',{recursive:true});const results=[];
 for(const [i,name] of files.entries()){
 const text=await readFile(name==='complete'?root+'/manuscript-database-erd.mmd':root+'/erd/'+name+'.mmd','utf8');
 const svg=await evaluate(`(async()=>{await window.mm.parse(${JSON.stringify(text)});return (await window.mm.render('diagram${i}',${JSON.stringify(text)})).svg})()`);
 await writeFile(root+'/erd/rendered/'+name+'.svg',svg,'utf8');results.push({name,parsed:true,rendered:true,bytes:Buffer.byteLength(svg)});console.log('Rendered '+name+' '+Buffer.byteLength(svg)+' bytes');
 }
 await writeFile('C:/xampp/htdocs/PCPE-Inventory-Management-System/.tmp/inspection-observed-location-erd-render.json',JSON.stringify(results,null,2));
 await command('Emulation.setDeviceMetricsOverride',{width:1600,height:1200,deviceScaleFactor:1,mobile:false});
 const preview=await readFile(root+'/erd/rendered/e-inspection.svg','utf8');
 await evaluate(`document.body.innerHTML=${JSON.stringify(preview)};document.body.style.cssText='margin:20px;background:white';document.querySelector('svg').style.cssText='width:1560px;height:1150px;max-width:none';true`);
 const shot=await command('Page.captureScreenshot',{format:'png'});
 await writeFile('C:/xampp/htdocs/PCPE-Inventory-Management-System/.tmp/inspection-observed-location-erd-preview.png',Buffer.from(shot.data,'base64'));

}catch(e){console.error(e);process.exitCode=1;}finally{try{await command('Browser.close')}catch{}socket?.close();browser?.kill();server.close();}
