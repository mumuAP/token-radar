import {readFileSync,writeFileSync,mkdirSync,cpSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import './dashboard/model.js';
import './dashboard/odds.js';
import './dashboard/farm.js';
import {buildDossier} from './vendor/makefun-board.ts';
// V5 keeps the offline contract; probabilities and farm costs share browser code.
// Resolve explicit CLI paths before falling back to the offline runner defaults.
const arg = (key, fallback) => {
  const index = process.argv.indexOf('--' + key);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing path after --${key}`);
  }
  return value;
};
const input=arg('input',existsSync('/input/snapshot.json')?'/input/snapshot.json':fileURLToPath(new URL('../token-radar-01-kit/input/snapshot.json',import.meta.url)));
const out=arg('output',process.env.MAKEFUN_OUTPUT_DIR??(existsSync('/input/snapshot.json')?'/output':'output'));
const snapshot = JSON.parse(readFileSync(input, 'utf8'));
if (!Array.isArray(snapshot.protocols) || !Array.isArray(snapshot.watchlist)) {
  throw new Error('Snapshot requires protocols and watchlist arrays');
}
const result=globalThis.RadarModel.run(snapshot);
// Scenario summaries use exactly the same plan function as the browser.
result.opportunities=globalThis.RadarFarm.opportunities(result.rows);
// Preserve modeled tracking exposure in emitted rows for reproducible explanations.
result.rows=result.rows.map(p=>{const farm=globalThis.RadarFarm.plan(p);return {...p,farm,farm_steps:farm.farm_steps};});
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'board.json'),JSON.stringify({rows:result.rows})+'\n');
writeFileSync(join(out,'data.js'),'window.RADAR='+JSON.stringify({snapshot,result})+';\n');
cpSync(new URL('./dashboard/',import.meta.url),join(out,'dashboard'),{recursive:true});
cpSync(new URL('./screenshots-v3/',import.meta.url),join(out,'screenshots'),{recursive:true});
if(!process.argv.includes('--preview'))writeFileSync(join(out,'dossier.json'),buildDossier(out,{text_max_bytes:65536}));
console.log(JSON.stringify({
  rows: result.rows.length,
  watch: result.rows.filter(protocol => protocol.watch).length,
  out
}));
