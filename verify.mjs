import { readFileSync, readdirSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';
import { buildDossier } from './vendor/makefun-board.ts';
import { median, growthFactor, maturityFactor, trackingDays, makeContext, scoreProtocol, validateSnapshot } from './src/score.ts';

let passed = 0;
function test(name, run) {
  try {
    run();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    throw new Error(`FAIL ${name}: ${error.message}`, { cause: error });
  }
}
const snapshot = JSON.parse(readFileSync('../token-radar-01-kit/input/snapshot.json'));
const board = JSON.parse(readFileSync('out-a/board.json'));
const { rows } = board;
const known = new Set(snapshot.protocols.map(p => p.slug));

test('board container and row bounds', () => {
  assert(Array.isArray(rows), 'rows must be an array');
  assert(rows.length >= 100, 'at least 100 rows required');
  assert(rows.length <= 4000, 'at most 4000 rows permitted');
  assert(readFileSync('out-a/board.json').length <= 8 * 1024 * 1024, 'board exceeds 8 MiB');
});
test('required fields and per-row contracts', () => {
  const seen = new Set();
  rows.forEach((row, index) => {
    const label = `row ${index + 1} (${row.slug})`;
    for (const key of ['slug', 'name', 'rank', 'implied_value_usd', 'farm_steps']) {
      assert(Object.hasOwn(row, key), `${label}: missing ${key}`);
    }
    assert.equal(typeof row.slug, 'string', `${label}: slug must be string`);
    assert(/^[^\s]{1,128}$/.test(row.slug), `${label}: invalid slug length or whitespace`);
    assert(known.has(row.slug), `${label}: slug absent from snapshot`);
    assert(!seen.has(row.slug), `${label}: duplicate slug`);
    seen.add(row.slug);
    assert.equal(typeof row.name, 'string', `${label}: name must be string`);
    assert(row.name.trim().length > 0, `${label}: empty name`);
    assert.equal(row.rank, index + 1, `${label}: rank must match consecutive value order`);
    assert(Number.isSafeInteger(row.implied_value_usd), `${label}: valuation must be safe integer`);
    assert(row.implied_value_usd > 0, `${label}: valuation must be positive`);
    assert(row.implied_value_usd <= 100000000000000, `${label}: valuation exceeds cap`);
    if (index > 0) {
      assert(rows[index - 1].implied_value_usd >= row.implied_value_usd, `${label}: value rises with rank`);
    }
    assert(Array.isArray(row.farm_steps), `${label}: steps must be array`);
    assert.equal(row.farm_steps.length, 4, `${label}: exactly four steps required`);
    row.farm_steps.forEach((step, stepIndex) => {
      assert.equal(typeof step, 'string', `${label}: step ${stepIndex + 1} must be text`);
      assert(step.trim().length >= 20, `${label}: step ${stepIndex + 1} too short`);
      assert(step.trim().length <= 600, `${label}: step ${stepIndex + 1} too long`);
    });
  });
  assert(new Set(rows.map(r => r.implied_value_usd)).size > 1, 'values must not all be equal');
});
test('watchlist is fully covered', () => {
  for (const slug of snapshot.watchlist) {
    assert(rows.some(r => r.slug === slug && r.watch), `missing watchlist member ${slug}`);
  }
});
test('model boundaries and missing observations', () => {
  assert.equal(median([]), 0.4, 'empty peers use fixed fallback');
  assert.equal(median([4, 1, 3, 2]), 3, 'even samples use upper median');
  assert.equal(growthFactor(null), 1, 'missing growth is neutral');
  assert.equal(growthFactor(-1000), 0.75, 'negative growth is bounded');
  assert.equal(growthFactor(1000), 1.25, 'positive growth is bounded');
  assert.equal(maturityFactor(null), 0.85, 'missing age fallback');
  assert.equal(maturityFactor(0), 0.8, 'new tracking lower bound');
  assert.equal(maturityFactor(7300), 1, 'maturity saturates');
  assert.equal(trackingDays('2026-01-01', '2027-01-01'), 0, 'future listing clamps to zero');
  assert.throws(() => growthFactor(NaN), /finite/, 'NaN growth must be rejected');
  assert.throws(() => maturityFactor(-1), /nonnegative/, 'negative age must be rejected');
  assert.throws(() => trackingDays('bad', null), /finite/, 'invalid snapshot date must fail');
  assert.throws(() => validateSnapshot({ ...snapshot, protocols: [snapshot.protocols[0], snapshot.protocols[0]] }), /duplicate/, 'duplicate input must fail');
  const context = makeContext(snapshot);
  const small = snapshot.protocols.find(p => context.peers.filter(q => q.category === p.category).length < 5);
  assert.equal(scoreProtocol(small, context).base, context.global, 'small categories fall back to global');
});
function files(directory) {
  return readdirSync(directory).sort().flatMap(name => {
    const path = directory + '/' + name;
    return statSync(path).isDirectory() ? files(path).map(child => name + '/' + child) : [name];
  });
}
test('eligible valuations retain original formula; references use sentinel', () => {
  const old = JSON.parse(readFileSync('out-baseline/board.json')).rows;
  for (const row of rows) {
    const previous = old.find(p => p.slug === row.slug);
    assert.equal(row.implied_value_usd, row.candidate ? previous.implied_value_usd : 1, `${row.slug}: eligibility valuation`);
  }
});
test('two runs produce identical complete output trees', () => {
  assert.deepEqual(files('out-a'), files('out-b'), 'output file sets differ');
  for (const path of files('out-a')) {
    assert(readFileSync('out-a/' + path).equals(readFileSync('out-b/' + path)), `nondeterministic output: ${path}`);
  }
});
test('dossier is canonical and within competition cap', () => {
  const bytes = readFileSync('out-a/dossier.json');
  assert(bytes.equals(Buffer.from(buildDossier('out-a', { text_max_bytes: 65536 }))), 'dossier differs from vendor output');
  assert(bytes.length <= 1572864, 'dossier exceeds competition cap');
});
test('screenshots have required PNG bounds', () => {
  const shots = readdirSync('screenshots');
  assert(shots.length >= 3 && shots.length <= 4, 'need three or four screenshots');
  for (const name of shots) {
    const bytes = readFileSync('screenshots/' + name);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name}: invalid PNG signature`);
    assert(bytes.length <= 524288, `${name}: too many bytes`);
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    assert(Math.max(width, height) <= 1440, `${name}: long side exceeds limit`);
    assert(Math.min(width, height) >= 800, `${name}: short side below limit`);
  }
});
test('offline source and exact vendor provenance', () => {
  const source = files('dashboard').map(path => readFileSync('dashboard/' + path, 'utf8')).join('');
  assert(Buffer.byteLength(source) < 65536, 'dashboard source exceeds dossier text budget');
  assert(!/https?:\/\//.test(source), 'dashboard contains network URL');
  const vendor = readFileSync('vendor/makefun-board.ts');
  assert(vendor.equals(readFileSync('../token-radar-01-kit/starter/vendor/makefun-board.ts')), 'vendor differs from kit');
  assert(!vendor.includes(Buffer.from('\r\n')), 'vendor must retain kit LF line endings');
});
console.log(`${passed} test groups passed`);
await import('./tests/regression.mjs');
