import assert from 'node:assert/strict';
import '../dashboard/model.js';
import '../dashboard/odds.js';

const data = [
  {slug: 'a', name: 'Alpha v2', symbol: null, gecko_id: null},
  {slug: 'b', name: 'Alpha Finance', symbol: 'A', gecko_id: null},
  {slug: 'c', name: 'Beta', symbol: null, gecko_id: null}
];
const encode = RadarOdds.encoder(data, '2026-12-01');
assert.deepEqual(encode(data[0]).family, [1, 1]);
const mutated = data.map(p => p.slug === 'a' ? {...p, symbol: 'X'} : p);
assert.deepEqual(RadarOdds.encoder(mutated, '2026-12-01')(mutated[0]).family,
  encode(data[0]).family);
const heldOut = RadarOdds.encoder([data[2]], '2026-12-01');
assert.deepEqual(heldOut(data[0]).family, [1 / 3, 0]);
assert.equal(RadarOdds.familyStem('Alpha Protocol v3'), 'alpha');
console.log('PASS own-label exclusion, held-out family absence, fold prior and stem');
