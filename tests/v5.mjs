import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs';
import vm from 'node:vm';
import '../dashboard/farm.js';
import '../dashboard/odds.js';
const load=path=>{
  const context={window:{}};
  vm.runInNewContext(readFileSync(path+'/data.js','utf8'),context);
  return JSON.parse(JSON.stringify(context.window.RADAR));
};
const before=load('out-before'),after=load('output');
function summary(data){
  const texts=data.result.rows.flatMap(p=>p.farm_steps.map(s=>s.split(p.name).join('PROTOCOL').replace(/\d+(?:[.,]\d+)*/g,'#')));
  return {unique:new Set(texts).size,total:texts.length,
    disclaimers:texts.filter(s=>s.includes('Conditional research workflow')).length,
    validation:data.result.validation,opportunities:RadarFarm.opportunities(data.result.rows),
    rows:data.result.rows.length,watch:data.result.rows.filter(p=>p.watch).length};
}
const report={before:summary(before),after:summary(after)};
const steak=before.result.rows.find(p=>p.name==='Steakhouse Financial');
report.peersBefore=before.snapshot.protocols.filter(p=>p.mcap_usd>0&&p.tvl_usd>0)
  .sort((a,b)=>Number(b.category===steak.category)-Number(a.category===steak.category)
    ||Math.abs(Math.log(a.tvl_usd/steak.tvl_usd))-Math.abs(Math.log(b.tvl_usd/steak.tvl_usd))
    ||a.slug.localeCompare(b.slug)).slice(0,5).map(p=>({name:p.name,category:p.category}));
report.sourceBytes=readdirSync('dashboard').reduce((n,f)=>n+statSync('dashboard/'+f).size,0);
report.methodBytes=statSync('dashboard/method.html').size;
assert(report.sourceBytes<=63500);
report.dossierBytes=statSync('output/dossier.json').size;
report.screenshots=readdirSync('screenshots-v3').map(name=>({name,bytes:statSync('screenshots-v3/'+name).size}));
writeFileSync('preview/v5-summary.json',JSON.stringify(report,null,2));
assert(report.after.unique>report.before.unique*1.15,'Meaningful normalized diversity improvement');
const page=readFileSync('dashboard/page.js','utf8');
const peerCode=page.slice(page.indexOf('function nearestPeers(p)'),page.indexOf('const originalDetail'));
const peerContext={snapshot:after.snapshot,RadarOdds};
vm.createContext(peerContext);
vm.runInContext(peerCode,peerContext);
for(const p of after.result.rows){
  peerContext.target=p;
  const peers=vm.runInContext('nearestPeers(target)',peerContext);
  assert.equal(peers.length,5);
  let leftSame=false;
  for(const q of peers){
    assert(q.mcap_usd>0&&q.tvl_usd>0&&!RadarOdds.excluded.test(q.category));
    assert(q.why.length>0);
    if(q.category!==p.category)leftSame=true;
    else assert(!leftSame,'same category first');
  }
  if(p.name==='Steakhouse Financial')report.peersAfter=JSON.parse(JSON.stringify(peers));
}
writeFileSync('preview/v5-summary.json',JSON.stringify(report,null,2));
for(const p of after.result.rows){
  assert(p.farm_steps.length>=3&&p.farm_steps.length<=12);
  for(const s of p.farm_steps){
    assert(!s.includes('..')&&!s.includes('Conditional research workflow'));
    assert(s.trim().length>=20&&s.trim().length<=600);
  }
}
for(const scenario of report.after.opportunities){
  assert.equal(Object.values(scenario.counts).reduce((a,b)=>a+b),after.result.rows.length);
  for(const verdict of ['FARM','THIN','SKIP'])assert.equal(scenario.counts[verdict],
    after.result.rows.filter(p=>RadarFarm.plan(p,scenario.capital).verdict===verdict).length);
}
console.log(JSON.stringify({before:report.before.unique,after:report.after.unique,opportunities:report.after.opportunities}));
