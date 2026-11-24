// Isolated real-browser regression. Every Axios request is mocked; no real accounts are accessed.
// Run from inventory-frontend: node scripts/temporary-password-browser-smoke.mjs
// Optional: CHROMIUM_PATH selects Chrome or Edge. All generated files stay in OS temp.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';

const root = process.cwd();
assert.ok(existsSync(path.join(root, 'src', 'Admin.jsx')), 'Run from inventory-frontend.');
const browserPath = process.env.CHROMIUM_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
assert.ok(browserPath && existsSync(browserPath), 'A local Chromium browser is required.');

const temporary = await mkdtemp(path.join(tmpdir(), 'pcpe-password-browser-'));
const profile = path.join(temporary, 'profile');
const entryId = path.join(root, '__temporary_password_smoke_entry.jsx');
const entryPath = '/__temporary_password_smoke_entry.jsx';
const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import axios from 'axios';
import Admin from '/src/Admin.jsx';
import EndUsers from '/src/EndUsers.jsx';
import '/src/index.css';
import '/src/App.css';
import '/src/AccountShell.css';
const panel = new URLSearchParams(location.search).get('panel') || 'admin';
window.mockOperations = [];
window.mockListReads = 0;
window.mockFailures = [];
window.delayReset = true;
window.omitPassword = false;
window.copiedValue = null;
window.userChangedPassword = false;
Object.defineProperty(navigator, 'clipboard', {
  configurable: true,
  value: { writeText: async (value) => { window.copiedValue = value; } },
});
const users = Array.from({ length: 10 }, (_, i) => ({
  user_id: i + 11, username: 'synthetic_' + panel + '_' + (i + 1),
  first_name: 'Synthetic', middle_name: '', last_name: 'Account ' + (i + 1),
  email: 'synthetic' + (i + 1) + '@example.test', position: 'Test fixture',
  contact_number: '', user_type_id: 2, user_type: 'Property Custodian',
  status_id: 16, office_id: 1, office_name: 'Synthetic office',
  password_status: i === 0 ? { state: 'temporary', changed_at: '2026-10-09T01:30:00Z' }
    : i === 1 || i === 9 ? { state: 'user_set', changed_at: '2026-10-09T02:30:00Z' }
    : { state: 'unknown', changed_at: null },
}));
axios.defaults.adapter = async (config) => {
  const payload = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const endpoint = new URL(config.url, location.origin).pathname.split('/').pop();
  let data;
  if (config.method === 'get' && endpoint === 'users') {
    if (!config.params?.mode) window.mockListReads++;
    if (window.userChangedPassword) users[9].password_status = { state: 'user_set', changed_at: '2026-10-09T04:30:00Z' };
    data = config.params?.mode === 'responsibilities'
      ? { active_assets: 0, open_inspections: 0, open_repairs: 0 }
      : { success: true, users, roles: [{ user_type_id: 2, role: 'Property Custodian' }], user_permissions: {} };
  } else if (config.method === 'get' && endpoint === 'end-users') {
    window.mockListReads++;
    if (window.userChangedPassword) users[9].password_status = { state: 'user_set', changed_at: '2026-10-09T04:30:00Z' };
    data = { success: true, end_users: users, positions: ['Test fixture'], offices: [{ office_id: 1, office_name: 'Synthetic office' }] };
  } else if (config.method === 'post' && ['users', 'end-users'].includes(endpoint) && ['create', 'reset_password'].includes(payload?.action)) {
    window.mockOperations.push({ action: payload.action, user_id: payload.user_id || null, username: payload.username || null });
    if (payload.action === 'reset_password' && window.delayReset) {
      await new Promise((resolve) => { window.releaseReset = resolve; });
    }
    if (payload.action === 'reset_password') {
      const user = users.find((account) => account.user_id === Number(payload.user_id));
      if (user) user.password_status = { state: 'temporary', changed_at: '2026-10-09T03:30:00Z' };
    }
    data = window.omitPassword
      ? { success: true }
      : { success: true, temporary_password: 'SYNTHETIC-ONLY-' + panel + '-' + payload.action };
  } else {
    window.mockFailures.push({ method: config.method, endpoint, action: payload?.action });
    throw new Error('Unmocked request blocked: ' + config.method + ' ' + endpoint);
  }
  return { data, status: 200, statusText: 'OK', headers: {}, config };
};
createRoot(document.getElementById('root')).render(
  <div className="app-wrapper account-app-shell">
    <div className="content-area" style={{ width: '100%', padding: '16px', boxSizing: 'border-box' }}>
      {panel === 'admin' ? <Admin /> : <EndUsers />}
    </div>
  </div>
);
`;

let server, browser, socket;
let sequence = 0;
let origin;
const pending = new Map();
const runtimeErrors = [];
const blockedExternalRequests = [];
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function until(check, label) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (await check()) return;
    await delay(100);
  }
  throw new Error('Timed out: ' + label);
}

function command(method, params = {}) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Timed out: ' + method));
    }, 15000);
    pending.set(id, {
      resolve: (result) => { clearTimeout(timeout); resolve(result); },
      reject: (error) => { clearTimeout(timeout); reject(error); },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || 'Browser expression failed.');
  return result.result.value;
}

async function click(label, selector = 'body') {
  await evaluate(`(() => {
    const scope = document.querySelector(${JSON.stringify(selector)});
    const button = [...scope.querySelectorAll('button')].find((item) => item.textContent.trim() === ${JSON.stringify(label)} && item.getClientRects().length);
    if (!button) throw new Error('Button not found: ' + ${JSON.stringify(label)});
    button.click();
  })()`);
  await delay(100);
}

async function fill(label, value) {
  await evaluate(`(() => {
    const group = [...document.querySelectorAll('.modal-overlay form .form-group')].find((item) => item.querySelector('label')?.textContent.trim().startsWith(${JSON.stringify(label)}));
    const field = group?.querySelector('input');
    if (!field) throw new Error('Field not found: ' + ${JSON.stringify(label)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}

async function credentialState() {
  return evaluate(`(() => {
    const dialog = document.querySelector('dialog.temporary-password-dialog');
    if (!dialog) return null;
    return {
      open: dialog.open, modal: dialog.matches(':modal'),
      title: dialog.querySelector('h3')?.textContent.trim(),
      values: [...dialog.querySelectorAll('input')].map((field) => ({ value: field.value, readOnly: field.readOnly, labelled: Boolean(field.labels?.length || field.getAttribute('aria-label') || field.getAttribute('aria-labelledby')) })),
      buttons: [...dialog.querySelectorAll('button')].map((button) => button.textContent.trim()),
      error: Boolean(dialog.querySelector('[role="alert"]')),
      text: dialog.innerText,
      focusInside: dialog.contains(document.activeElement),
      visible: dialog.getBoundingClientRect().bottom > 0 && dialog.getBoundingClientRect().top < innerHeight,
    };
  })()`);
}

async function assertCredentials(panel, username, action) {
  await until(() => evaluate('Boolean(document.querySelector("dialog.temporary-password-dialog")?.open)'), panel + ' credentials dialog');
  const state = await credentialState();
  assert.equal(state.modal, true, 'Credential dialog enters the native browser top layer.');
  assert.equal(state.title, 'Save temporary password');
  assert.equal(state.focusInside, true, 'Credential dialog receives focus.');
  assert.equal(state.visible, true, 'Credential dialog is visible even when the table is scrolled.');
  assert.ok(state.values.some((field) => field.value === username && field.readOnly && field.labelled));
  assert.ok(state.values.some((field) => field.value === 'SYNTHETIC-ONLY-' + panel + '-' + action && field.readOnly && field.labelled));
  assert.ok(state.buttons.includes('Copy password'));
  assert.ok(state.buttons.includes('I saved the password'));
  return state;
}

async function openReset(panel) {
  await evaluate(`(() => {
    const content = document.querySelector('.content-area');
    content.scrollTop = content.scrollHeight;
  })()`);
  assert.ok(await evaluate('document.querySelector(".content-area").scrollTop > 0'), 'Reset starts with the table scrolled.');
  const lastRow = '.custom-table tbody tr:last-child';
  const username = await evaluate(`document.querySelector(${JSON.stringify(lastRow)})?.innerText.match(/synthetic_[a-z]+_10/)?.[0]`);
  assert.equal(username, 'synthetic_' + panel + '_10');
  if (panel === 'admin') {
    await evaluate(`document.querySelector(${JSON.stringify(lastRow)}).querySelector('.admin-more-actions').click()`);
    await click('Reset and show temporary password', '.admin-action-popover:popover-open');
  } else {
    await evaluate(`document.querySelector(${JSON.stringify(lastRow)}).querySelector('[title="Edit end user"]').click()`);
    await click('Reset and show temporary password', '.modal-overlay:not(.confirm-overlay)');
  }
  await until(() => evaluate('Boolean(document.querySelector(".confirm-overlay"))'), 'Reset confirmation');
  return username;
}

try {
  server = await createServer({
    configFile: false, root, cacheDir: path.join(temporary, 'vite-cache'),
    plugins: [react(), {
      name: 'temporary-password-smoke-fixture',
      resolveId(id) { if (id === entryPath) return entryId; },
      load(id) { if (id === entryId) return entry; },
      configureServer(vite) {
        vite.middlewares.use(async (request, response, next) => {
          if (request.url.split('?')[0] !== '/__temporary_password_smoke') return next();
          response.setHeader('Content-Type', 'text/html');
          response.end(await vite.transformIndexHtml('/__temporary_password_smoke', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>.custom-table tbody tr{height:72px}</style></head><body><div id="root"></div><script type="module" src="' + entryPath + '"></script></body></html>'));
        });
      },
    }],
    server: { host: '127.0.0.1', port: 5196, strictPort: true }, logLevel: 'error',
  });
  await server.listen();
  origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  await until(() => existsSync(path.join(profile, 'DevToolsActivePort')), 'Browser startup');
  const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(targets.find((target) => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.text);
    if (message.method === 'Fetch.requestPaused') {
      const { requestId, request } = message.params;
      if (!request.url.startsWith(origin + '/') && !request.url.startsWith('data:')) {
        blockedExternalRequests.push(request.url);
        void command('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
      } else void command('Fetch.continueRequest', { requestId }).catch(() => {});
    }
    const promise = pending.get(message.id);
    if (promise) {
      pending.delete(message.id);
      if (message.error) promise.reject(new Error(message.error.message));
      else promise.resolve(message.result);
    }
  });
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
  await command('Emulation.setDeviceMetricsOverride', { width: 1000, height: 600, deviceScaleFactor: 1, mobile: false });

  const results = [];
  for (const panel of ['admin', 'endusers']) {
    await command('Page.navigate', { url: origin + '/__temporary_password_smoke?panel=' + panel });
    await until(() => evaluate('document.querySelectorAll(".custom-table tbody tr").length === 10'), panel + ' user list');
    const statusLabels = await evaluate('[...document.querySelectorAll("[data-password-status]")].map((status) => status.innerText)');
    assert.ok(statusLabels.includes('Temporary password — awaiting user change'));
    assert.ok(statusLabels.includes('Password changed by user'));
    assert.ok(statusLabels.includes('Password status unknown'));
    const username = await openReset(panel);
    assert.match(await evaluate('document.querySelector(".confirm-overlay").innerText'), /old password will stop working/);
    await evaluate(`(() => {
      const button = [...document.querySelectorAll('.confirm-overlay button')].find((item) => item.textContent.trim() === 'Reset and show temporary password');
      button.click(); button.click();
    })()`);
    await delay(100);
    assert.equal(await evaluate('window.mockOperations.filter((operation) => operation.action === "reset_password").length'), 1, 'Repeated reset clicks make one mocked POST.');
    assert.equal(Number(await evaluate('window.mockOperations[0].user_id')), 20);
    await evaluate('window.releaseReset()');
    await assertCredentials(panel, username, 'reset_password');
    await until(() => evaluate('window.mockListReads >= 2 && document.querySelector(".custom-table tbody tr:last-child [data-password-status]")?.dataset.passwordStatus === "temporary"'), 'Reset refreshes account password status');
    await click('Copy password', 'dialog.temporary-password-dialog');
    assert.equal(await evaluate('window.copiedValue'), 'SYNTHETIC-ONLY-' + panel + '-reset_password');
    await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await command('Input.dispatchMouseEvent', { type: 'mousePressed', x: 2, y: 2, button: 'left', clickCount: 1 });
    await command('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 2, y: 2, button: 'left', clickCount: 1 });
    await delay(3300);
    assert.equal((await credentialState()).modal, true, 'Result survives toast timeout, Escape and backdrop click.');
    await click('I saved the password', 'dialog.temporary-password-dialog');
    assert.ok(!await evaluate('Boolean(document.querySelector("dialog.temporary-password-dialog")?.open)'));

    const readsBeforeRefresh = await evaluate('window.mockListReads');
    await evaluate('window.userChangedPassword = true');
    await click('Refresh accounts');
    await until(() => evaluate('window.mockListReads > ' + readsBeforeRefresh + ' && document.querySelector(".custom-table tbody tr:last-child [data-password-status]")?.dataset.passwordStatus === "user_set"'), 'Refresh accounts sees a later user password change');
    await evaluate('window.userChangedPassword = false');

    await evaluate('window.delayReset = false; window.omitPassword = true');
    await openReset(panel);
    await click('Reset and show temporary password', '.confirm-overlay');
    await until(() => evaluate('Boolean(document.querySelector("dialog.temporary-password-dialog")?.open)'), 'Missing password result');
    const missing = await credentialState();
    assert.equal(missing.modal, true);
    assert.equal(missing.error, true, 'Missing response password is an explicit visible error.');
    assert.ok(missing.text.toLowerCase().includes('password'));
    assert.ok(missing.values.some((field) => field.value === username));
    assert.ok(!missing.values.some((field) => field.value.startsWith('SYNTHETIC-ONLY-')));
    assert.ok(!missing.buttons.includes('Copy password'));
    assert.ok(missing.buttons.includes('Close'));
    await click('Close', 'dialog.temporary-password-dialog');

    await evaluate('window.omitPassword = false');
    await click(panel === 'admin' ? 'Add User' : 'Add New End User');
    const createdUsername = 'synthetic_new_' + panel;
    await fill('First Name', 'Synthetic');
    await fill('Last Name', 'Created account');
    await fill('Username', createdUsername);
    await fill('Email', 'synthetic-created@example.test');
    await click(panel === 'admin' ? 'Create User' : 'Create End User', '.modal-overlay form');
    await assertCredentials(panel, createdUsername, 'create');
    assert.equal(await evaluate('window.mockOperations.filter((operation) => operation.action === "create").length'), 1);
    assert.deepEqual(await evaluate('window.mockFailures'), []);
    await click('I saved the password', 'dialog.temporary-password-dialog');
    results.push({ panel, passwordStatusLabels: true, resetRefreshesStatus: true, manualRefreshSeesUserChange: true, resetFromScrolledTable: true, singleResetRequest: true, durableDialog: true, copy: true, missingPasswordError: true, creationAccountCorrect: true });
  }
  assert.deepEqual(runtimeErrors, []);
  assert.deepEqual(blockedExternalRequests, [], 'Fixture requested only its isolated local server.');
  console.log(JSON.stringify(results));
} finally {
  socket?.close();
  if (browser && browser.exitCode === null) {
    const exited = new Promise((resolve) => browser.once('exit', resolve));
    browser.kill();
    await Promise.race([exited, delay(3000)]);
  }
  await server?.close();
  assert.equal(path.dirname(path.resolve(temporary)), path.resolve(tmpdir()));
  await rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
