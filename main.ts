import {
 fileURLToPath }
 from 'node:url';
import {
 makeContext, scoreProtocol }
 from './src/score.ts';
import {
readFileSync,writeFileSync,mkdirSync,cpSync,existsSync}
 from 'node:fs';
import {
join}
 from 'node:path';
import {
buildDossier}
 from './vendor/makefun-board.ts';
const arg=(k:string,d:string)=>{
const i=process.argv.indexOf('--'+k);
return i<0?d:process.argv[i+1]}
;
const localInput = new URL('../token-radar-01-kit/input/snapshot.json', import.meta.url);
const defaultInput = existsSync('/input/snapshot.json') ? '/input/snapshot.json' : fileURLToPath(localInput);
const input = arg('input', defaultInput);
const s=JSON.parse(readFileSync(input.endsWith('.json')?input:join(input,'snapshot.json'),'utf8'));
const out=arg('output',process.env.MAKEFUN_OUTPUT_DIR ?? (existsSync('/input/snapshot.json') ? '/output' : 'output'));
const context = makeContext(s);
const global = context.global;
const rows=s.protocols.map((p:any)=>{
 const {
 base, days, growth, maturity, value, peer_count, candidate, recorded, reason }
 = scoreProtocol(p, context);
 const chain=p.chains[0]??'recorded network';
 const action=/Lending/i.test(p.category??'')?'supply $25 of an accepted asset without borrowing':/Dex|Exchange|AMM/i.test(p.category??'')?'swap $10 of an asset and inspect price impact before confirming':/Bridge/i.test(p.category??'')?'quote a $10 transfer and confirm destination liquidity before proceeding':'inspect the documented deposit or usage flow with a maximum $25 test amount';
 return {
...p,rank:0,implied_value_usd:value,watch:s.watchlist.includes(p.slug),recorded,candidate,reason,days,base,growth,maturity,peer_count,low:candidate?Math.round(value*.5):null,high:candidate?Math.round(value*1.8):null,farm_steps:[
 `Research ${p.name} for 15 minutes at $0 cost: verify the official domain independently, current availability on ${chain}, eligibility and audit history. The snapshot does not confirm rewards or token issuance.`,
 `Budget 10 minutes: reserve at most $5 for network fees on ${chain} and $25 test capital. Obtain current fee quotes; stop if the fee budget is exceeded. Capital can be lost and is not a fee.`,
 `If the verified interface supports it, ${action}. Allow 15 minutes, cap fees at $2 and reject unlimited approvals. This is a category-based research plan, not a verified live workflow.`,
 `After 7 days, spend 10 minutes reviewing ${p.name} activity and withdrawal terms. Test exit with the remaining $3 fee budget, revoke unused approvals and save transaction receipts. Do not repeat solely for speculative rewards.`]}
;
}
).sort((a:any,b:any)=>b.implied_value_usd-a.implied_value_usd||a.slug.localeCompare(b.slug,'en'));
rows.forEach((r:any,i:number)=>r.rank=i+1);
mkdirSync(out,{
recursive:true}
);
writeFileSync(join(out,'board.json'),JSON.stringify({
rows}
)+'\n');
writeFileSync(join(out,'data.js'),'window.RADAR='+JSON.stringify({
as_of:s.as_of,rows,global}
)+';\n');
cpSync(new URL('./dashboard/',import.meta.url),join(out,'dashboard'),{
recursive:true}
);
cpSync(new URL('./screenshots/',import.meta.url),join(out,'screenshots'),{
recursive:true}
);
if(!process.argv.includes('--preview'))writeFileSync(join(out,'dossier.json'),buildDossier(out,{
text_max_bytes:65536}
));
console.log(JSON.stringify({
rows:rows.length,watch:rows.filter((r:any)=>r.watch).length,out}
));
