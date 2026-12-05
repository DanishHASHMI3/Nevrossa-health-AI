/** Temporary headless-Chrome screenshot helper (CDP, true mobile viewport). */
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';

const [width, height, url, out] = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9222;
const profile = `C:/Users/dspch/AppData/Local/Temp/chrome-shot-${process.pid}`;

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    'about:blank',
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`);
  return res.json();
}

let page;
for (let i = 0; i < 40; i += 1) {
  try {
    const list = await targets();
    page = list.find((t) => t.type === 'page');
    if (page) break;
  } catch {}
  await sleep(250);
}
if (!page) {
  chrome.kill();
  throw new Error('Chrome did not expose a page target');
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let nextId = 1;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await send('Page.enable');
if (process.env.SESSION) {
  await send('Network.enable');
  await send('Network.setCookie', {
    name: 'nevrossa_session',
    value: process.env.SESSION,
    domain: 'localhost',
    path: '/',
    httpOnly: true,
  });
}
await send('Emulation.setDeviceMetricsOverride', {
  width: Number(width),
  height: Number(height),
  deviceScaleFactor: 1,
  mobile: false,
});
await send('Page.navigate', { url });
await sleep(6000);

if (process.env.CLICK) {
  await send('Runtime.evaluate', {
    expression: `document.querySelector(${JSON.stringify(process.env.CLICK)})?.click()`,
  });
  await sleep(1000);
}

const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
await writeFile(out, Buffer.from(shot.data, 'base64'));

const metrics = await send('Runtime.evaluate', {
  expression: 'JSON.stringify({w: innerWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight})',
  returnByValue: true,
});
console.log(out, metrics.result.value);

const overflow = await send('Runtime.evaluate', {
  expression: `JSON.stringify([...document.querySelectorAll('body *')]
    .map(el => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.width > 0 && r.right > innerWidth + 1)
    .slice(0, 12)
    .map(({ el, r }) => ({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className || '').slice(0, 90),
      left: Math.round(r.left),
      right: Math.round(r.right),
      width: Math.round(r.width),
      text: (el.textContent || '').trim().slice(0, 40),
    })))`,
  returnByValue: true,
});
if (JSON.parse(metrics.result.value).sw > JSON.parse(metrics.result.value).w) {
  console.log(overflow.result.value);
}

ws.close();
chrome.kill();
