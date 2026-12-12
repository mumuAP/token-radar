import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import vm from 'node:vm';
import '../dashboard/model.js';
import '../dashboard/odds.js';
import {candidates} from '../chrome-path.mjs';
const load=dir=>{const c={window:{}};vm.runInNewContext(readFileSync(dir+'/data.js','utf8'),c);return JSON.parse(JSON.stringify(c.window.RADAR));};
const before=load('out-before'),after=load('output');
const odds=RadarOdds.train(after.snapshot);
const audit=after.result.rows.filter(p=>!p.listed_at).map(p=>{
  const years=odds.predict.years(p);
  const counter={...p,listed_at:new Date(Date.parse(after.snapshot.as_of)-years*31557600000).toISOString()};
  const probability=q=>1-(1-odds.predict(q))**(1/Math.max(1,odds.predict.years(q)));
  const delta=Math.abs(probability(p)-probability(counter));
  assert(delta<1e-9);
  assert.equal(RadarOdds.encoder(odds.data,after.snapshot.as_of)(p).age.length,1);
  const peers=after.result.rows.filter(q=>q.category===p.category&&q.listed_at).map(q=>q.probability).sort((a,b)=>a-b);
  const p75=peers[Math.floor(peers.length*.75)]??null;
  const old=before.result.rows.find(q=>q.slug===p.slug);
  // P75 is an audit, not a cap: isolate missingness with an exact counterfactual.
  assert(p75===null||Number.isFinite(p.probability-p75));
  return {name:p.name,beforeProbability:old.probability,afterProbability:p.probability,beforeRank:old.rank,afterRank:p.rank,years,delta,p75,aboveP75:p75===null?null:p.probability-p75};
});
assert.equal(audit.length,7);
assert(new Set(after.result.rows.map(p=>p.farm.hours)).size>1);
for(const p of after.result.rows){
  assert(p.farm_steps.at(-1).includes(p.farm.reason));
  assert(p.farm.reason.includes(p.farm.net.toFixed(2)));
  assert(Math.abs(p.farm.steps.reduce((s,q)=>s+q[1],0)-p.farm.fees)<1e-8);
  assert(Math.abs(p.farm.steps.reduce((s,q)=>s+q[2],0)/60-p.farm.hours)<1e-8);
  p.farm.steps.forEach(q=>assert(q[1]>=0&&q[2]>=0));
}
for(const platform of ['win32','linux','darwin']){
  assert.equal(candidates(platform,{CHROME_PATH:'override',PATH:''})[0],'override');
  assert(candidates(platform,{PROGRAMFILES:'Programs',PATH:''}).length>0);
}
const summary=data=>({validation:data.result.validation,counts:data.result.rows.reduce((s,p)=>(s[p.farm.verdict]=(s[p.farm.verdict]||0)+1,s),{}),rows:data.result.rows.length,watch:data.result.rows.filter(p=>p.watch).length});
mkdirSync('preview',{recursive:true});
writeFileSync('preview/v4-report-data.json',JSON.stringify({before:summary(before),after:summary(after),audit,top15:after.result.rows.slice(0,15).map(p=>({name:p.name,age:p.listed_at?p.tracking_years:'日期未知',probability:p.probability,value:p.implied_value_usd,verdict:p.farm.verdict})),limitations:['Cross-sectional labels, not future issuance','Non-nested selection','Linux/macOS candidate paths tested; real browser only on current Windows'],tests:{counterfactual:true,farmArithmetic:true,platformCandidates:true}},null,2));
writeFileSync('odds-validation.json',JSON.stringify(odds.report,null,2));
writeFileSync('model-v3-results.json',JSON.stringify(summary(after),null,2));
console.log(JSON.stringify({audit,counts:summary(after).counts,cv:odds.report.cv,forward:odds.report.cohort}));
