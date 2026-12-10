import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { growthFactor, maturityFactor, median, peerRatio, makeContext, scoreProtocol, eligibility } from '../src/score.ts';
import { buildDossier } from '../vendor/makefun-board.ts';

const root = resolve('.');
const input = resolve('../token-radar-01-kit/input/snapshot.json');
const snapshot = JSON.parse(readFileSync(input));
const board = JSON.parse(readFileSync('out-a/board.json'));

check('candidate priority and hard evidence cannot be overridden', () => {
  const candidates = board.rows.filter(row => row.candidate);
  const watches = board.rows.filter(row => row.watch);
  assert.equal(watches.length, 40, 'all sealed watchlist records present');
  assert(watches.every(row => row.candidate), 'all watchlist records qualify on this snapshot');
  assert(candidates.every(row => row.rank <= candidates.length), 'candidates occupy contiguous front segment');
  assert(board.rows.filter(row => !row.candidate).every(row => row.implied_value_usd === 1), 'references all have sentinel');
  for (const slug of ['wbtc', 'binance-staked-eth', 'usdt0']) {
    assert.equal(board.rows.find(row => row.slug === slug).candidate, false, `${slug}: asset must not qualify`);
  }
  for (const slug of ['saturn', 'reti-pooling', 'b14g']) {
    assert.equal(board.rows.find(row => row.slug === slug).candidate, true, `${slug}: official protocol distinction`);
  }
  const sample = snapshot.protocols.find(p => p.slug === 'saturn');
  for (const patch of [{ symbol: 'X' }, { gecko_id: 'x' }, { mcap_usd: 0 }, { category: 'CEX' }, { category: 'Bridge' }, { category: 'Canonical Bridge' }, { category: 'Cross Chain Bridge' }]) {
    assert.equal(eligibility({ ...sample, ...patch }, snapshot.watchlist).candidate, false, `hard override ${JSON.stringify(patch)}`);
  }
  console.log(JSON.stringify({ candidates: candidates.length, watchMin: Math.min(...watches.map(r => r.rank)), watchMax: Math.max(...watches.map(r => r.rank)), watchTop40: watches.filter(r => r.rank <= 40).length }));
});

function check(name, fn) {
  try {
    fn();
    console.log(`PASS regression: ${name}`);
  } catch (cause) {
    throw new Error(`Regression failed: ${name}: ${cause.message}`, { cause });
  }
}

check('growth boundary table', () => {
  const cases = [[null, 1], [-51, .75], [-50, .75], [-20, .9], [0, 1], [20, 1.1], [50, 1.25], [51, 1.25]];
  for (const [change, expected] of cases) {
    assert.equal(growthFactor(change), expected, `growth ${change}`);
  }
  for (const invalid of [NaN, Infinity, -Infinity]) {
    assert.throws(() => growthFactor(invalid), /finite/, `reject growth ${invalid}`);
  }
});

check('maturity boundary table', () => {
  for (const [days, expected] of [[null, .85], [0, .8], [365, .9], [730, 1], [731, 1]]) {
    assert.equal(maturityFactor(days), expected, `maturity ${days}`);
  }
  assert.throws(() => maturityFactor(-1), /nonnegative/, 'negative maturity input');
  assert.throws(() => maturityFactor(Infinity), /finite/, 'infinite maturity input');
});

function protocol(slug, category, ratio) {
  return {
    slug,
    name: slug,
    category,
    chains: ['Ethereum'],
    tvl_usd: 1000,
    mcap_usd: ratio * 1000,
    change_7d: null,
    listed_at: null,
    symbol: 'TEST',
    gecko_id: null,
  };
}

check('peer clipping and median do not mutate input', () => {
  const values = [3, 1, 4, 2];
  assert.equal(median(values), 3, 'upper middle, not average');
  assert.deepEqual(values, [3, 1, 4, 2], 'median must not reorder caller input');
  assert.equal(peerRatio(protocol('low', 'A', .001)), .05, 'ratio floor');
  assert.equal(peerRatio(protocol('high', 'A', 99)), 3, 'ratio ceiling');
  assert.throws(() => peerRatio(protocol('zero', 'A', 0)), /positive/, 'zero cap is not a peer');
});

check('category threshold table selects correct population', () => {
  for (const count of [0, 1, 4, 5, 6]) {
    const protocols = Array.from({ length: count }, (_, i) => protocol(`a-${i}`, 'A', 2));
    protocols.push(...Array.from({ length: 10 }, (_, i) => protocol(`b-${i}`, 'B', .2)));
    const context = makeContext({ as_of: '2026-01-01', protocols, watchlist: [] });
    const result = scoreProtocol(protocol('target', 'A', 0), context);
    assert.equal(result.peer_count, count, `category count ${count}`);
    assert.equal(result.base, count >= 5 ? 2 : .2, `fallback threshold ${count}`);
  }
  const empty = makeContext({ as_of: '2026-01-01', protocols: [], watchlist: [] });
  assert.equal(empty.global, .4, 'empty peer population fallback');
  const tiny = { ...protocol('tiny', 'A', 0), tvl_usd: 0, symbol: null, mcap_usd: null };
  assert.equal(scoreProtocol(tiny, empty).value, 1, 'minimum positive integer');
  const huge = { ...tiny, tvl_usd: Number.MAX_VALUE };
  assert.throws(() => scoreProtocol(huge, empty), /limits/, 'overflow must not serialize');
});

check('independent full-snapshot valuation oracle', () => {
  // This oracle does not call production scoring helpers.
  const observations = snapshot.protocols.filter(p => p.tvl_usd > 0 && p.mcap_usd > 0);
  function referenceMultiple(population) {
    const ratios = population.map(p => Math.min(3, Math.max(.05, p.mcap_usd / p.tvl_usd)));
    ratios.sort((a, b) => a - b);
    return ratios.length ? ratios[Math.floor(ratios.length / 2)] : .4;
  }
  const global = referenceMultiple(observations);
  const expected = snapshot.protocols.map(p => {
    const peers = observations.filter(q => q.category === p.category);
    const multiple = peers.length < 5 ? global : referenceMultiple(peers);
    const change = p.change_7d === null ? 0 : p.change_7d;
    const bounded = change < -50 ? -50 : change > 50 ? 50 : change;
    const growth = 1 + bounded / 200;
    const age = p.listed_at === null ? null : Math.max(0, (Date.parse(snapshot.as_of) - Date.parse(p.listed_at)) / 86400000);
    const maturity = age === null ? .85 : .8 + .2 * Math.min(age / 730, 1);
    const hard = [p.symbol, p.gecko_id, p.mcap_usd].some(v => v !== null && v !== undefined && v !== '');
    const bridge = ['CEX', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge'].includes(p.category);
    const product = ['Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'Stablecoin Wrapper', 'Staking Pool'].includes(p.category)
      || /\b(wrapped|staked|staking)\b/i.test(p.name)
      || /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i.test(p.name)
      || /\s+v?\d+(\.\d+)?$/i.test(p.name);
    const eligible = !hard && !bridge && p.slug !== 'wbtc' && (snapshot.watchlist.includes(p.slug) || !product);
    const value = eligible ? Math.max(1, Math.round(p.tvl_usd * multiple * growth * maturity)) : 1;
    return { slug: p.slug, value, multiple, peers: peers.length, age };
  });
  expected.sort((a, b) => b.value - a.value || a.slug.localeCompare(b.slug, 'en'));
  assert.equal(board.rows.length, expected.length, 'oracle row count');
  expected.forEach((reference, index) => {
    const row = board.rows[index];
    assert.equal(row.slug, reference.slug, `oracle rank ${index + 1}`);
    assert.equal(row.implied_value_usd, reference.value, `${row.slug}: oracle valuation`);
    assert.equal(row.base, reference.multiple, `${row.slug}: oracle multiple`);
    assert.equal(row.peer_count, reference.peers, `${row.slug}: oracle category count`);
    assert.equal(row.days, reference.age, `${row.slug}: oracle age`);
    const original = snapshot.protocols.find(p => p.slug === row.slug);
    assert.equal(row.recorded, [original.symbol, original.gecko_id, original.mcap_usd].some(v => v !== null && v !== undefined && v !== ''), `${row.slug}: token group`);
    assert.equal(row.watch, snapshot.watchlist.includes(row.slug), `${row.slug}: watch group`);
  });
});

/** Minimal DOM records outputs and dispatches the actual installed listeners. */
function dashboardHarness(data, query = '') {
  const elements = new Map();
  function element(key) {
    if (elements.has(key)) return elements.get(key);
    const node = {
      value: '',
      innerHTML: '',
      textContent: '',
      dataset: {},
      style: {},
      listeners: {},
      active: false,
      open: false,
      classList: { toggle(name, active) { node.active = active; } },
      addEventListener(type, listener) { node.listeners[type] = listener; },
      showModal() { node.open = true; },
      close() { node.open = false; },
      click() { node.onclick?.({ target: node }); },
      after(child) { node.afterNode = child; },
    };
    elements.set(key, node);
    return node;
  }
  const buttons = ['watch', 'early', 'live', 'all'].map(mode => {
    const button = element(`[data-mode="${mode}"]`);
    button.dataset.mode = mode;
    return button;
  });
  element('#sort').value = 'value';
  const document = {
    querySelector: element,
    querySelectorAll: () => buttons,
    createElement: name => element(`created-${name}`),
  };
  const context = createContext({ window: { RADAR: data }, document, location: { search: query }, URLSearchParams });
  runInContext(readFileSync('dashboard/app.js', 'utf8'), context, { timeout: 1000 });
  function change(selector, value, event) {
    const node = element(selector);
    node.value = value;
    node.listeners[event]();
  }
  function slugs() {
    return [...element('#rows').innerHTML.matchAll(/data-slug="([^"]+)"/g)].map(match => match[1]);
  }
  return { element, change, slugs };
}

check('actual dashboard listeners: modes, search, category, sorting and details', () => {
  const data = { rows: board.rows, as_of: snapshot.as_of };
  const ui = dashboardHarness(data);
  assert.equal(ui.slugs().length, snapshot.watchlist.length, 'initial watchlist');
  ui.element('[data-mode="all"]').click();
  assert.equal(ui.slugs().length, board.rows.length, 'all mode');
  ui.element('[data-mode="live"]').click();
  assert.equal(ui.slugs().length, board.rows.filter(r => !r.candidate).length, 'reference mode');
  assert(ui.element('#rows').innerHTML.includes('Reference · 1*'), 'sentinel explicitly labelled');
  assert(!ui.element('#rows').innerHTML.includes('>$1</td>'), 'sentinel must not look like a valuation');
  const reference = board.rows.find(r => !r.candidate);
  ui.element('#rows').onclick({ target: { closest: () => ({ dataset: { slug: reference.slug } }) } });
  assert(ui.element('#detailbody').innerHTML.includes('sorting placeholder'), 'reference detail explains sentinel');
  assert(!ui.element('#detailbody').innerHTML.includes('Scenario range'), 'references have no valuation band');
  ui.element('.close').click();
  ui.element('[data-mode="early"]').click();
  assert.equal(ui.slugs().length, board.rows.filter(r => r.candidate).length, 'candidate mode');
  ui.element('[data-mode="all"]').click();
  const target = board.rows.find(r => r.category && r.chains.length);
  ui.change('#search', target.name.toUpperCase(), 'input');
  assert(ui.slugs().includes(target.slug), 'case-insensitive name search');
  ui.change('#search', '', 'input');
  ui.change('#search', target.chains[0].toUpperCase(), 'input');
  assert(ui.slugs().includes(target.slug), 'case-insensitive chain search');
  ui.change('#search', '', 'input');
  ui.change('#category', target.category, 'change');
  assert.equal(ui.slugs().length, board.rows.filter(r => r.category === target.category).length, 'category filter');
  ui.change('#category', '', 'change');
  ui.change('#sort', 'tvl', 'change');
  const byTvl = [...board.rows].sort((a, b) => b.tvl_usd - a.tvl_usd);
  assert.deepEqual(ui.slugs(), byTvl.map(r => r.slug), 'TVL sort');
  ui.change('#sort', 'growth', 'change');
  const byGrowth = [...board.rows].sort((a, b) => (b.change_7d ?? -Infinity) - (a.change_7d ?? -Infinity));
  assert.deepEqual(ui.slugs(), byGrowth.map(r => r.slug), 'growth sort including missing values');
  ui.change('#sort', 'value', 'change');
  assert.deepEqual(ui.slugs(), board.rows.map(r => r.slug), 'restore implied-value rank order');
  assert.doesNotThrow(() => {
    ui.element('#rows').onkeydown({ key: 'Enter', target: { closest: () => null } });
  }, 'keyboard events outside a protocol row must be ignored');
  const rowTarget = { closest: () => ({ dataset: { slug: target.slug } }) };
  ui.element('#rows').onclick({ target: rowTarget });
  assert(ui.element('#detail').open, 'click opens detail dialog');
  assert(ui.element('#detailbody').innerHTML.includes('Trace the estimate'), 'detail valuation rendered');
  ui.element('.close').click();
  assert(!ui.element('#detail').open, 'close button closes dialog');
  ui.element('#rows').onkeydown({ key: 'Enter', target: rowTarget });
  assert(ui.element('#detail').open, 'keyboard opens detail dialog');
  ui.element('#model').click();
  assert(ui.element('#detailbody').innerHTML.includes('A model, not a forecast.'), 'model notes button');
  ui.change('#search', 'no-such-protocol-xyz', 'input');
  assert.equal(ui.slugs().length, 0, 'empty results');
  assert(ui.element('#rows').innerHTML.includes('No matches'), 'empty state message');
  const linked = dashboardHarness(data, '?early=1');
  assert.equal(linked.slugs().length, board.rows.filter(r => r.candidate).length, 'query-string filter initialization');
  assert(linked.element('.filters').afterNode.textContent.includes('wrapped'), 'expanded record warning');
});

check('untrusted snapshot text is escaped in table, options and detail', () => {
  const attack = '<img src=x onerror="alert(1)"> & \'test\'';
  const row = { ...board.rows[0], slug: 'safe-slug', name: attack, category: attack, chains: [attack], watch: true, farm_steps: [attack, attack, attack, attack] };
  const ui = dashboardHarness({ rows: [row], as_of: snapshot.as_of }, '?detail=1');
  for (const selector of ['#rows', '#category', '#detailbody']) {
    const html = ui.element(selector).innerHTML;
    assert(!html.includes('<img'), `${selector}: injected element must not survive`);
    assert(html.includes('&lt;img'), `${selector}: escaped payload remains readable`);
    assert(html.includes('&quot;'), `${selector}: quotes escaped`);
    assert(html.includes('&#39;'), `${selector}: apostrophes escaped`);
  }
});

function hashes(directory) {
  const result = {};
  function walk(path, prefix) {
    for (const name of readdirSync(path).sort()) {
      const relative = prefix + name;
      const full = join(path, name);
      if (statSync(full).isDirectory()) walk(full, relative + '/');
      else result[relative] = createHash('sha256').update(readFileSync(full)).digest('hex');
    }
  }
  walk(directory, '');
  return result;
}

check('isolated runs, canonical dossier and changed-input source isolation', () => {
  const temp = mkdtempSync(resolve('preview/regression-'));
  const first = join(temp, 'first');
  const second = join(temp, 'second');
  const before = { dashboard: hashes('dashboard'), src: hashes('src'), vendor: hashes('vendor') };
  const snapshotBefore = readFileSync(input);
  function run(output, source = input) {
    execFileSync(process.execPath, ['main.ts', '--input', source, '--output', output], { cwd: root, stdio: 'pipe' });
  }
  run(first);
  run(second);
  assert.deepEqual(hashes(first), hashes(second), 'independent output file sets and SHA256 hashes');
  assert(readFileSync(join(first, 'board.json')).equals(readFileSync('out-a/board.json')), 'isolated board matches current board');
  assert(readFileSync(join(first, 'dossier.json')).equals(Buffer.from(buildDossier(first, { text_max_bytes: 65536 }))), 'isolated canonical dossier');
  const changed = structuredClone(snapshot);
  changed.protocols[0].tvl_usd *= 2;
  const variant = join(temp, 'variant.json');
  writeFileSync(variant, JSON.stringify(changed));
  const third = join(temp, 'third');
  run(third, variant);
  assert(!readFileSync(join(first, 'board.json')).equals(readFileSync(join(third, 'board.json'))), 'changed snapshot must affect output');
  assert.deepEqual({ dashboard: hashes('dashboard'), src: hashes('src'), vendor: hashes('vendor') }, before, 'runs must not mutate source trees');
  assert(readFileSync(input).equals(snapshotBefore), 'official snapshot must remain untouched');
  assert(readFileSync(join(first, 'board.json')).equals(readFileSync(join(second, 'board.json'))), 'variant run must not contaminate prior output');
  console.log(`Retained independent regression artifacts: ${temp}`);
});
