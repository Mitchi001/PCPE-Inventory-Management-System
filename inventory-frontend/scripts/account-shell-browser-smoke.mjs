// Uses a local Chromium installation and mocked API responses; no live records are changed.
// Run from inventory-frontend: node scripts/account-shell-browser-smoke.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { getStaffNavItems } from '../src/access.js';

const browserPath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
assert.ok(browserPath, 'Set CHROMIUM_PATH to a local Chromium executable.');
const root = process.cwd();
const fixture = await mkdtemp(path.join(root, '.account-shell-smoke-'));
const profile = await mkdtemp(path.join(tmpdir(), 'pcpe-enduser-browser-'));
let server;
let browser;
let socket;
const pending = new Map();
let sequence = 0;
const runtimeErrors = [];
const consoleErrors = [];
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
import App from '/src/App.jsx';
const role = new URLSearchParams(location.search).get('role') || 'Property Custodian';
const user = {user_id:1,first_name:'Test',last_name:'Account',username:'test',user_type:role,disabled_pages:[],profile_picture:null};
axios.defaults.adapter = async config => {
  if (config.method !== 'get') throw Error('This fixture does not allow writes');
  const url = new URL(config.url, location.origin);
  let data = {assets:[],users:[],roles:[],classifications:[],categories:[],articles:[],locations:[],offices:[],suppliers:[],fund_sources:[],unit_measures:[],deliveries:[],maintenance_logs:[],transfer_requests:[],notifications:[],sessions:[],records:[],data:[],assignments:[],inspections:[],inspectors:[],rows:[],technicians:[],reports:[],reviews:[],versions:[],issued:[],available:[],end_users:[],condition_rates:[],replacement_rules:[],near_eol_assets:[],recent_activity:[],recent_scans:[],stats:{},summary:{},parameters:{warning_threshold_percent:80,repair_window_months:12,frequent_repair_threshold:3}};
  if(url.pathname.endsWith('/auth')) data = {authenticated:true,user};
  if(url.pathname.endsWith('/settings')) data = {...data,...user};
  if(url.pathname.endsWith('/issuance') && url.searchParams.has('end_user_id')) data=[];
  return {data,status:200,statusText:'OK',headers:{},config};
};
createRoot(document.getElementById('root')).render(<App />);
`);
  server = await createServer({ configFile: false, root, plugins: [react()], server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  await server.listen();
  browser = spawn(browserPath, ['--headless=new', '--ignore-certificate-errors', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'browser startup');
  const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket = new WebSocket(targets.find(item => item.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once:true }); socket.addEventListener('error', reject, { once:true }); });
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') consoleErrors.push(message.params.args.map(arg => arg.description || arg.value).join(' '));
    const promise = pending.get(message.id);
    if (promise) { pending.delete(message.id); if (message.error) promise.reject(new Error(message.error.message)); else promise.resolve(message.result); }
  });
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Emulation.setDeviceMetricsOverride', { width:1280, height:900, deviceScaleFactor:1, mobile:false });
  const address = server.httpServer.address();
  const origin = process.argv.includes('--live-dev-server') ? 'https://localhost:5173' : `http://127.0.0.1:${address.port}`;

  const roles = process.argv.includes('--end-user') ? ['End User'] : ['Admin','Property Custodian','Clerk Inventory','Inspector','Technician','Head Technician - IT','Head Technician - Non-IT','End User'];
  for (const role of roles) {
    await command('Emulation.setDeviceMetricsOverride', {width:1440,height:1000,deviceScaleFactor:1,mobile:false});
    await command('Page.navigate', {url:`${origin}/${path.basename(fixture)}/index.html?role=${encodeURIComponent(role)}`});
    await until(() => evaluate(`document.querySelectorAll('.page-account-controls').length === 1`), role + ' initial account controls');
    assert.equal(await evaluate(`document.querySelectorAll('.top-header').length`), 0, role + ' has no top header');
    assert.ok(await visible('Bohol Island State University'));
    if (process.argv.includes('--hmr')) {
      const contextModule = server.moduleGraph.getModuleById(path.join(root, 'src/pageAccountContext.js').replaceAll('\\', '/'));
      assert.ok(contextModule, 'Shared account context is loaded');
      await server.reloadModule(contextModule);
      await delay(1000);
      await until(() => evaluate(`document.querySelectorAll('.page-account-controls').length === 1`), role + ' controls survive a live update');
    }

    const navSelector = role === 'End User' ? '.enduser-sidebar' : '.sidebar';
    async function selectNav(label) {
      await evaluate(`(() => {const button=[...document.querySelectorAll(${JSON.stringify(navSelector + ' button')})].find(b=>b.title===${JSON.stringify(label)});if(!button)throw Error('Missing navigation '+${JSON.stringify(label)});button.click();})()`);
      await delay(200);
      await until(() => evaluate(`document.querySelectorAll('.page-account-controls').length === 1`), role + ' / ' + label + ' title controls');
      assert.equal(await evaluate(`document.querySelector('.page-account-profile-copy strong').textContent`), 'Test Account');
      assert.ok(await evaluate(`(() => {
        const profile = document.querySelector('.page-account-profile');
        const card = profile.closest('.account-page-heading');
        const rect = profile.getBoundingClientRect();
        const heading = card.getBoundingClientRect();
        return profile.checkVisibility() && rect.width > 0 && rect.height > 0 && rect.left >= heading.left && rect.right <= heading.right && rect.top >= heading.top && rect.bottom <= heading.bottom;
      })()`), role + ' / ' + label + ' profile is visible inside its title card');
      if (role !== 'Admin') assert.ok(await evaluate(`document.querySelector('.page-account-bell')?.checkVisibility()`), role + ' / ' + label + ' bell is visible');
      if (role === 'End User') await screenshot('End-User-' + label.replaceAll(' ', '-'));

    }
    for (const item of getStaffNavItems(role)) {
      if(item.children) {
        await evaluate(`document.querySelector(${JSON.stringify(navSelector + ' [title="' + item.label + '"]')}).click()`);
        for (const child of item.children) await selectNav(child.label);
      } else await selectNav(item.label);
    }
    await evaluate(`document.querySelector('.page-account-profile').click()`);
    await delay(200);
    await until(() => evaluate(`document.querySelectorAll('.page-account-controls').length === 1`), role + ' profile');
    if (role !== 'Admin') {
      await evaluate(`document.querySelector('.page-account-bell').click()`);
      if (role !== 'End User') {
        await until(() => evaluate(`!!document.querySelector('.page-account-popover')`), 'notification popover');
        await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        await until(() => evaluate(`!document.querySelector('.page-account-popover')`), 'Escape closes notifications');
      }
    }
    await screenshot(role.replaceAll(' ','-') + '-desktop');
    await command('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
    await delay(300); // Let the responsive shell settle after the viewport changes.
    await evaluate(`document.querySelector('[aria-label="Open menu"]').click()`);
    await until(() => evaluate(`document.activeElement.getAttribute('aria-label') === 'Close menu'`), role + ' mobile focus');
    await screenshot(role.replaceAll(' ','-') + '-mobile-menu');
    await command('Input.dispatchKeyEvent', {type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
    await until(() => evaluate(`document.activeElement.getAttribute('aria-label') === 'Open menu'`), role + ' menu closes');
    assert.ok(await evaluate(`document.querySelector('.account-page-heading').scrollWidth <= document.querySelector('.account-page-heading').clientWidth + 1`), role + ' title card fits mobile');
    console.log('Passed account layout and navigation: ' + role);
  }
  assert.deepEqual(runtimeErrors, []);
  if (screenshots) console.log('Screenshots: ' + screenshots);
} catch (error) {
  if (socket?.readyState === WebSocket.OPEN) {
    console.error(await evaluate(`(() => { const nav=document.querySelector('.enduser-sidebar'); const button=nav?.querySelector('button'); const before=document.activeElement?.outerHTML?.slice(0,200); button?.focus(); return {before,after:document.activeElement?.outerHTML?.slice(0,200),inert:nav?.inert,display:button && getComputedStyle(button).display,visibility:button && getComputedStyle(button).visibility,rect:button?.getBoundingClientRect().toJSON()}; })()`));
    console.error(await evaluate(`document.querySelector('dialog')?.innerText || document.body.innerText`));
    console.error(runtimeErrors, consoleErrors);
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
