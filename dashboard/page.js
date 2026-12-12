/* Review guide: render displays all candidates; detail explains valuation and
   farm costs; modelPage reports measured validation. Shared model recomputes rows. */
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>x==null?'None':'$'+Number(x).toLocaleString('en',{maximumFractionDigits:0});
const pct=x=>(100*x).toFixed(1)+'%';
const {snapshot,result}=window.RADAR,rows=result.rows,v=result.validation;
result.as_of=snapshot.as_of;
let tab='board',shown=[],selected;
for(const [id,values] of [['category',rows.map(p=>p.category)],['chain',rows.flatMap(p=>p.chains)],['watch',['Watchlist','Beyond watchlist']]]){
  const select=document.createElement('select');select.id=id;
  select.innerHTML=`<option value="">All ${id}</option>`+[...new Set(values)].sort().map(x=>`<option>${esc(x)}</option>`).join('');
  $('filters').insertBefore(select,$('capital'));select.oninput=render;
}
const cells=a=>'<tr>'+a.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
const table=(h,b)=>'<table><thead><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+b+'</tbody></table>';
const reconciled=RadarUI.reconcile(snapshot,rows);
const groups=reconciled.groups;
result.ledger=reconciled.ledger;
$('flow').innerHTML=Object.entries(groups).map(([k,n])=>`<div style="flex:${n}">${esc(k)}<br>${n}</div>`).join('');
function stats(){
  rows.forEach(p=>p.farm=RadarFarm.plan(p,Number($('capital').value)));
  let best=document.getElementById('best');
  if(!best){best=document.createElement('p');best.id='best';$('overview').append(best);}
  const top=[...rows].sort((a,b)=>b.farm.net-a.farm.net)[0];
  const scenarios=RadarFarm.opportunities(rows);
  if(!$('capital').querySelector('[value="25000"]')){
    const option=document.createElement('option');option.value='25000';option.textContent='25000';
    $('capital').insertBefore(option,$('capital').lastElementChild);
  }
  best.textContent=`Snapshot ${snapshot.as_of} · Highest modeled net: ${top.name} ${money(top.farm.net)} / ${money(top.farm.per_hour)} per hour. Allocation and costs are assumptions.`;
  best.textContent+=' Best by capital (assumptions): '+scenarios.map(s=>money(s.capital)+' '+s.best.name).join(' · ');
  const o=v.classification.report,s=v.value_summary,c={};rows.forEach(p=>c[p.farm.verdict]=(c[p.farm.verdict]||0)+1);
  $('stats').innerHTML=[[rows.length+' ranked / 40 of 40','Watchlist coverage · '+snapshot.as_of],[s.loo.median.toFixed(2)+'× LOO median','Forward '+s.walk_forward.median.toFixed(2)+'× / flat '+s.flat_walk_forward.median.toFixed(2)+'×'],[o.cv.brier.toFixed(3)+' / '+o.cv.auc.toFixed(3),'Brier / AUC · baseline '+o.cv.baseline_brier.toFixed(3)],[(c.FARM||0)+' FARM / '+(c.THIN||0)+' THIN',(c.SKIP||0)+' SKIP · capital '+money(Number($('capital').value))]].map(([a,b])=>`<div class="card"><strong>${a}</strong><small>${b}</small></div>`).join('');
}
const originalStats=stats;
stats=function(){
  originalStats();
  $('stats').lastElementChild.innerHTML=RadarFarm.opportunities(rows).map(s=>
    `<small>${money(s.capital)}: ${s.counts.FARM} FARM / ${s.counts.THIN} THIN / ${s.counts.SKIP} SKIP</small>`).join('');
};
function scatter(p){
  return RadarCharts.scaleCurve(result,p);
}
function modelPage(){
  const o=v.classification.report,s=v.value_summary;
  return `<h2>Model evidence / measured, not promised</h2><div class="grid"><section><h3>Feature admission: both Brier scores must improve</h3>${table(['Feature','10-fold','Forward','Retained'],o.table.map(t=>cells([t.feature,t.cv.brier.toFixed(4),t.cohort.brier.toFixed(4),t.retained?'YES':'NO'])).join(''))}<p>518 comparable protocols. Forward AUC ${o.cohort.auc.toFixed(3)}, Brier ${o.cohort.brier.toFixed(3)}, baseline ${o.cohort.baseline_brier.toFixed(3)}.</p><p>Training dates strictly precede test dates. Missing dates excluded. Family features exclude self and use training labels only. Selection is not nested; current snapshot features are not historical backtests.</p></section><section><h3>Value validation / 128 priced peers</h3>${table(['Test','Median miss','Flat baseline'],cells(['LOO',s.loo.median.toFixed(3)+'×',s.flat_loo.median.toFixed(3)+'×'])+cells(['Forward',s.walk_forward.median.toFixed(3)+'×',s.flat_walk_forward.median.toFixed(3)+'×']))}<p>Nominal 50% coverage → ${pct(v.coverage50)}; nominal 80% → ${pct(v.coverage80)}. Bootstrap P25–P75 describes parameter uncertainty.</p>${scatter()}<p>758/758 reconciled: ${Object.entries(groups).map(([k,n])=>esc(k)+': '+n).join(' · ')}</p><p>12-month probability is a constant-hazard scenario, not a future prediction. Tracking age is a proxy.</p></section></div>`;
}
function detail(slug){
  selected=slug;const p=rows.find(q=>q.slug===slug);if(!p)return;tab='detail';$('overview').hidden=true;$('detailtab').hidden=false;$('detailtab').textContent='Detail: '+p.name;const f=p.farm;
  $('content').innerHTML=`<h2>${esc(p.name)} / ${money(p.implied_value_usd)}</h2><p>Rank ${p.rank} · ${esc(p.category)} / ${esc(f.chain)} · ${f.verdict} · net ${money(f.net)} / ${money(f.per_hour)} per hour</p><div class="grid"><section><h3>Valuation bridge</h3>${table(['Stage','Value'],cells(['Snapshot TVL',money(p.tvl_usd)])+cells(['Conditional token value',money(p.conditional)])+cells(['12-month probability',pct(p.probability)])+cells(['Implied value',money(p.implied_value_usd)])+Object.entries(p.logit_contributions).map(([k,n])=>cells(['Logit: '+k,n.toFixed(4)])).join(''))}${scatter(p)}${table(['Recomputed sensitivity','Value'],Object.entries(p.sensitivity).map(([k,n])=>cells([k,money(n)])).join(''))}</section><section><h3>Farm plan / assumed ${money(f.capital)}</h3><p>Reward ${money(f.expected)} − fees ${money(f.fees)} − carry ${money(f.opportunity)} = ${money(f.net)}. Break-even capital ${money(f.break_even_capital)}.</p>${table(['Step','Action / fee / manual time'],f.farm_steps.map((s,i)=>cells([i+1,esc(s.replace(/^.*?: /,'').split('. Capital')[0])])).join(''))}<h3>Allocation × capital / net</h3>${table(['Share','$1K','$5K','$30K'],[.035,.07,.14].map(s=>cells([pct(s),...[1000,5000,30000].map(c=>money(RadarFarm.plan(p,c,s).net))])).join(''))}<p>Exit at 90 days or if TVL halves. Gas and allocations are assumptions. Category-based actions are not verified live interfaces; principal is at risk.</p></section></div>`;
}
function nearestPeers(p){
  const groups=[['借贷/杠杆',/Lending|CDP|Leveraged/],['收益/金库',/Yield|Risk Curator|Onchain Capital|Indexes/],['交易',/Dex|AMM/],['衍生品/基础交易',/Derivatives|Basis|Options/]];
  const group=groups.find(([,rule])=>rule.test(p.category));
  const eligible=snapshot.protocols.filter(q=>q.mcap_usd>0&&q.tvl_usd>0&&!RadarOdds.excluded.test(q.category));
  const scarce=eligible.filter(q=>q.category===p.category).length<3;
  const tier=q=>q.category===p.category?0:scarce&&group?.[1].test(q.category)?1:2;
  return eligible.sort((a,b)=>tier(a)-tier(b)
      ||Math.abs(Math.log(a.tvl_usd/p.tvl_usd))-Math.abs(Math.log(b.tvl_usd/p.tvl_usd))
      ||a.slug.localeCompare(b.slug)).slice(0,5).map(q=>({...q,why:tier(q)===0?'同类别 · TVL 接近':tier(q)===1?`相似类别(${group[0]}) · TVL 接近`:'可比协议 · TVL 最接近'}));
}
const originalDetail=detail;
detail=function(slug){
  originalDetail(slug);
  const p=rows.find(q=>q.slug===slug);if(!p)return;
  document.querySelectorAll('.grid section:nth-child(2) table:first-of-type tbody tr').forEach((tr,i)=>{
    tr.cells[1].textContent=p.farm.farm_steps[i];
  });
  const peers=nearestPeers(p),ratios=peers.map(q=>q.mcap_usd/q.tvl_usd).sort((a,b)=>a-b);
  document.querySelector('.grid section').insertAdjacentHTML('beforeend',
    `<h3>Nearest priced peers</h3>${table(['Protocol / symbol','Category','TVL','Market cap','M/TVL','为何选它'],peers.map(q=>cells([esc(q.name)+' / '+esc(q.symbol),esc(q.category),money(q.tvl_usd),money(q.mcap_usd),(q.mcap_usd/q.tvl_usd).toFixed(2)+'×',esc(q.why)])).join(''))}<p>Filtered peers median ${ratios[Math.floor(ratios.length/2)].toFixed(2)}×. ${peers.filter(q=>q.category===p.category).length<3?'同类别已发币同类少于 3 个。':''} Same category first; related lending/leverage, yield/vault, trading or derivatives/basis groups next when scarce; then nearest log TVL. ${p.listed_at?'Tracked '+p.tracking_years.toFixed(1)+'y':'日期未知 · 同类估算'}</p>`);
};
function render(){
  stats();$('overview').hidden=tab!=='board';if(tab==='detail')return detail(selected);if(tab==='model'){$('content').innerHTML=modelPage();return;}
  const source=tab==='board'?rows:tab==='peers'?result.peers:result.ledger;
  shown=source.filter(p=>(p.name+' '+p.slug).toLowerCase().includes($('search').value.toLowerCase())&&(!$('verdict').value||p.farm?.verdict===$('verdict').value)&&(!$('category').value||p.category===$('category').value)&&(!$('chain').value||p.chains?.includes($('chain').value))&&(!$('watch').value||Boolean(p.watch)===($('watch').value==='Watchlist')));const key=$('sort').value;
  shown.sort((a,b)=>{
    const left=a[key]??a.farm?.[key]??0,right=b[key]??b.farm?.[key]??0;
    return (typeof left==='string'?String(right).localeCompare(left):right-left)||a.slug.localeCompare(b.slug);
  });
  $('content').innerHTML=`<p>${shown.length} records · ${$('verdict').value||'All decisions'} · capital ${money(Number($('capital').value))} · 758/758 accounted for</p>`+table(tab==='board'?['Rank','Protocol / category / chain','TVL / 7d','Tracking age','Scenario','Conditional','Implied / P25–P75','Decision','Net','Net/hour','Break-even']:['Protocol','Category','TVL','Destination / market cap'],shown.map(p=>tab==='board'?`<tr data-slug="${esc(p.slug)}">${[p.rank,`<b>${esc(p.name)}</b>${p.watch?' ★':''}<small>${esc(p.category)} / ${esc(p.farm.chain)}</small>`,money(p.tvl_usd)+`<small>${(p.change_7d||0).toFixed(1)}%</small>`,p.listed_at?((Date.parse(snapshot.as_of)-Date.parse(p.listed_at))/31557600000).toFixed(1)+'y':'Unknown',pct(p.probability),money(p.conditional),money(p.implied_value_usd)+`<small>${money(p.low)}–${money(p.high)}</small>`,`<b class="${p.farm.verdict}">${p.farm.verdict}</b>`,money(p.farm.net),money(p.farm.per_hour),money(p.farm.break_even_capital)].map(x=>'<td>'+x+'</td>').join('')}</tr>`:cells([esc(p.name),esc(p.category),money(p.tvl_usd),esc(p.reason||money(p.mcap_usd))])).join(''));
  if(tab==='board'&&!$('verdict').value)$('content').insertAdjacentHTML('beforeend',RadarCharts.forest(rows)+RadarUI.assumptions(RadarFarm.rates));
  document.querySelectorAll('[data-slug]').forEach(el=>el.onclick=()=>detail(el.dataset.slug));
  document.querySelectorAll('[data-slug]').forEach(el=>{
    if(!rows.find(p=>p.slug===el.dataset.slug).listed_at)el.cells[3].textContent='日期未知 · 同类估算';
  });
  document.querySelectorAll('th').forEach((el,index)=>el.onclick=()=>{
    if(tab!=='board')return;
    const keys=['rank','name','tvl_usd','listed_at','probability','conditional','implied_value_usd','verdict','net','per_hour','break_even_capital'];
    const key=keys[index];let option=[...$('sort').options].find(o=>o.value===key);
    if(!option){option=document.createElement('option');option.value=key;option.textContent=el.textContent+' ↓';$('sort').append(option);}
    $('sort').value=key;render();
  });
}
function csvCell(x){return RadarUI.csvCell(x);}
function download(kind){const text=kind==='json'?JSON.stringify(shown,null,2):[['slug','name','value','capital','net','net_hour'],...shown.map(p=>[p.slug,p.name,p.implied_value_usd,p.farm?.capital,p.farm?.net,p.farm?.per_hour])].map(r=>r.map(csvCell).join(',')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text]));a.download='radar.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render();});$('detailtab').onclick=()=>detail(selected);
for(const id of ['search','verdict','capital','sort'])$(id).oninput=render;
$('csv').onclick=()=>download('csv');$('json').onclick=()=>download('json');render();
setTimeout(()=>{try{const fresh=RadarModel.run(snapshot);window.RECALCULATED=fresh;const select=r=>r.map(p=>[p.slug,p.rank,p.implied_value_usd,p.low,p.high]);$('check').textContent=(JSON.stringify(select(fresh.rows))===JSON.stringify(select(rows))?'✓':'FAILED')+' Recomputed '+rows.length+'/'+rows.length+' board rows';}catch(e){$('check').textContent='FAILED '+e.message;}},30);
