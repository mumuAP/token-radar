import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Standalone browser integration: run main.ts first. No npm or network services.
const root = resolve(import.meta.dirname, '..');
const board = JSON.parse(readFileSync(join(root, 'output/board.json'))).rows;
const profile = mkdtempSync(join(tmpdir(), 'signal-chrome-'));
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const child = spawn(chrome, [
  '--headless=new', '--disable-gpu', '--no-first-run',
  '--disable-background-networking', '--disable-component-update',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolveEndpoint, reject) => {
  let output = '';
  const timer = setTimeout(() => reject(Error('Chrome startup timeout')), 15000);
  child.once('error', reject);
  child.stderr.on('data', chunk => {
    output += chunk;
    const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (match) { clearTimeout(timer); resolveEndpoint(match[1]); }
  });
});
const socket = new WebSocket(endpoint);
await new Promise((ready, reject) => {
  socket.onopen = ready;
  socket.onerror = reject;
});
let sequence = 0;
const pending = new Map();
const exceptions = [];
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params);
  const handler = pending.get(message.id);
  if (!handler) return;
  clearTimeout(handler.timer);
  pending.delete(message.id);
  if (message.error) handler.reject(Error(JSON.stringify(message.error)));
  else handler.resolve(message.result);
};
function cdp(method, params = {}, sessionId) {
  return new Promise((resolveCall, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error('CDP timeout: ' + method));
    }, 120000);
    pending.set(id, { resolve: resolveCall, reject, timer });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
const target = await cdp('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await cdp('Target.attachToTarget', {
  targetId: target.targetId, flatten: true
});
const call = (method, params) => cdp(method, params, sessionId);
async function evaluate(expression) {
  const response = await call('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true
  });
  if (response.exceptionDetails) throw Error(JSON.stringify(response.exceptionDetails));
  return response.result.value;
}
const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function input(id, value) {
  await evaluate(`(() => {
    const field = document.getElementById(${JSON.stringify(id)});
    field.value = ${JSON.stringify(value)};
    field.dispatchEvent(new Event('input', {bubbles:true}));
  })()`);
}
async function reset() {
  for (const id of ['search', 'category', 'chain', 'verdict']) await input(id, '');
  await input('sort', 'implied_value_usd');
}
const slugs = () => evaluate(`Array.from(document.querySelectorAll('#content tr[data-slug]'), r => r.dataset.slug)`);
// Parse quoted CSV, including escaped quotes and embedded CR/LF, independently.
function parseCsv(text) {
  const records = [], record = [];
  let value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === ',' || c === '\n')) {
      record.push(value); value = '';
      if (c === '\n') { records.push([...record]); record.length = 0; }
    } else value += c;
  }
  assert.equal(quoted, false, 'CSV quotes must balance');
  record.push(value); records.push(record);
  return records;
}
try {
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Page.navigate', { url: pathToFileURL(join(root, 'output/dashboard/index.html')).href });
  let verified = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    const text = await evaluate(`document.getElementById('check')?.textContent || ''`);
    if (text.startsWith('✓')) { verified = true; break; }
    if (text.includes('FAILED')) throw Error(text);
    await new Promise(resolveWait => setTimeout(resolveWait, 250));
  }
  assert(verified, 'browser must finish its own refit');
  assert.equal(board.length, 193);
  assert.deepEqual(await slugs(), board.map(p => p.slug));
  const rendered = await evaluate(`rows.map(p => [p.slug,p.rank,p.implied_value_usd,p.low,p.high])`);
  assert.deepEqual(rendered, board.map(p => [p.slug,p.rank,p.implied_value_usd,p.low,p.high]));
  assert(await evaluate(`rows.every(p => document.querySelector('[data-slug="'+p.slug+'"]').textContent.includes(money(p.implied_value_usd)))`));
  assert.equal(await evaluate(`Array.from(document.querySelectorAll('#flow b')).reduce((s,e)=>s+Number(e.textContent),0)`), 758);
  await click('[data-tab="ledger"]');
  assert.equal((await slugs()).length, 758);
  const destinations = await evaluate(`Array.from(document.querySelectorAll('#content tbody tr'),r=>r.cells[3].textContent)`);
  assert.equal(destinations.filter(x => x === 'Watchlist').length, 40);
  assert.equal(destinations.filter(x => x === 'Off-list').length, 153);
  await click('[data-tab="peers"]');
  assert.equal((await slugs()).length, 128);
  await click('#content tbody tr');
  assert.match(await evaluate(`document.getElementById('detailbody').textContent`), /Not assigned a candidate valuation/);
  await click('#close');
  await click('[data-tab="model"]');
  const notes = await evaluate(`document.getElementById('content').textContent`);
  assert.match(notes, /NOT historical backtests/);
  assert.match(notes, /26 calibration and 26 audit/);
  assert.match(notes, /34.6% \/ 80.8%/);
  assert(await evaluate(`Array.from(document.querySelectorAll('.chart h3')).some(e=>e.textContent.includes('26 targets'))`));
  await click('[data-tab="board"]');
  await click('#content tbody tr');
  assert(await evaluate(`document.getElementById('detail').open`));
  assert(await evaluate(`['conditional market cap','P25–P75','NEAREST RECORDED PEER','Break-even'].every(s=>document.getElementById('detailbody').textContent.includes(s))`));
  assert(await evaluate(`document.getElementById('detailbody').textContent.includes(money(rows[0].conditional))`));
  assert(await evaluate(`document.querySelectorAll('#detailbody .chart').length >= 4`));
  await click('#close');
  const example = board.find(p => p.chains.includes('Ethereum'));
  await input('category', example.category);
  await input('chain', 'Ethereum');
  await input('verdict', example.farm.verdict);
  await input('search', example.slug);
  const expected = board.filter(p => p.category === example.category && p.chains.includes('Ethereum') && p.farm.verdict === example.farm.verdict && (p.name+' '+p.slug).toLowerCase().includes(example.slug));
  assert.deepEqual(await slugs(), expected.map(p => p.slug));
  assert(await evaluate(`document.querySelector('.charts').textContent.includes(shown[0].name)`));
  await reset();
  for (const key of ['probability', 'per_hour']) {
    await input('sort', key);
    const sorted = [...board].sort((a,b) => (b[key] ?? b.farm[key]) - (a[key] ?? a.farm[key]) || a.slug.localeCompare(b.slug));
    assert.deepEqual(await slugs(), sorted.map(p => p.slug));
  }
  await reset();
  // Capture the actual Blob constructed by the UI without writing downloads.
  await evaluate(`window.testBlobs=[];URL.createObjectURL=b=>{testBlobs.push(b);return 'blob:test'};URL.revokeObjectURL=()=>{};HTMLAnchorElement.prototype.click=function(){}`);
  await click('#json');
  assert.deepEqual(JSON.parse(await evaluate(`testBlobs.at(-1).text()`)), board);
  await click('#csv');
  const csv = parseCsv(await evaluate(`testBlobs.at(-1).text()`));
  assert.equal(csv.length, board.length + 1);
  csv.slice(1).forEach((r,i) => {
    assert.equal(r[0], board[i].slug);
    assert.equal(Number(r[2]), board[i].implied_value_usd);
    assert.equal(Number(r[4]), board[i].farm.per_hour);
  });
  await input('chain', 'Ethereum');
  await click('#json');
  const subset = JSON.parse(await evaluate(`testBlobs.at(-1).text()`));
  assert.deepEqual(subset, board.filter(p => p.chains.includes('Ethereum')));
  await input('search', 'no-protocol-with-this-exact-search');
  assert.deepEqual(await slugs(), []);
  await click('#json');
  assert.deepEqual(JSON.parse(await evaluate(`testBlobs.at(-1).text()`)), []);
  await click('#csv');
  const emptyCsv = parseCsv(await evaluate(`testBlobs.at(-1).text()`));
  assert.equal(emptyCsv.length, 1, 'empty CSV still has a header');
  assert.equal(emptyCsv[0].length, 5);
  await reset();
  const hostile = '=1+1,"quoted"\n<img src=x onerror="window.injected=1">';
  await evaluate(`rows[0].name=${JSON.stringify(hostile)};render()`);
  assert.equal(await evaluate(`document.querySelector('#content tbody b').textContent`), hostile);
  assert.equal(await evaluate(`Boolean(window.injected)`), false);
  await click('#json');
  assert.equal(JSON.parse(await evaluate(`testBlobs.at(-1).text()`))[0].name, hostile);
  await click('#csv');
  assert.equal(parseCsv(await evaluate(`testBlobs.at(-1).text()`))[1][1], "'" + hostile);
  // Corrupt data before startup: the browser must never show a successful check.
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `const original=setTimeout;window.setTimeout=(fn,ms)=>original(()=>{if(window.RADAR)RADAR.result.rows[0].implied_value_usd+=123;fn()},ms);` });
  await call('Page.reload', { ignoreCache: true });
  let failure = '';
  for (let i = 0; i < 120; i++) {
    failure = await evaluate(`document.getElementById('check')?.textContent || ''`);
    if (failure.includes('FAILED')) break;
    await new Promise(resolveWait => setTimeout(resolveWait, 250));
  }
  assert.match(failure, /FAILED/);
  assert(!failure.startsWith('✓'));
  assert.equal(exceptions.length, 0, 'no uncaught browser errors');
  console.log('PASS Chrome: four tabs, ledger, board, detail, filters, sorting, exports, escaping, coverage, failure state');
} finally {
  await cdp('Browser.close').catch(() => {});
  socket.close();
}
