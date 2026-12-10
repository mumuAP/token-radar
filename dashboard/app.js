const { rows, as_of } = window.RADAR;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'Unknown').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+(n>=1e9?(n/1e9).toFixed(2)+'B':n>=1e6?(n/1e6).toFixed(1)+'M':Math.round(n).toLocaleString('en'));
let mode='watch';
$('#date').textContent=as_of;
$('#stats').innerHTML=[[rows.length,'RECORDS / CANDIDATES + REFERENCES'],[rows.filter(r=>r.watch).length+'/40','WATCHLIST COVERED'],[rows.filter(r=>r.candidate).length,'ELIGIBLE CANDIDATES'],['1*','REFERENCE SORT PLACEHOLDER']].map(([v,l])=>`<div class="stat"><strong>${v}</strong><span>${l}</span></div>`).join('');
$('#category').innerHTML+=[...new Set(rows.map(r=>r.category).filter(Boolean))].sort().map(c=>`<option>${esc(c)}</option>`).join('');
/** Membership comes from records, never from an inferred launch promise. */
function matchesMode(row) {
  switch (mode) {
    case 'watch': return row.watch;
    case 'early': return row.candidate;
    case 'live': return !row.candidate;
    case 'all': return true;
    default: return false;
  }
}

function compareRows(left, right) {
  const sort = $('#sort').value;
  if (sort === 'tvl') return right.tvl_usd - left.tvl_usd;
  if (sort === 'growth') {
    // Explicit missing ordering avoids Infinity - Infinity producing NaN.
    if (left.change_7d === null && right.change_7d === null) return 0;
    if (left.change_7d === null) return 1;
    if (right.change_7d === null) return -1;
    return right.change_7d - left.change_7d;
  }
  return left.rank - right.rank;
}

function selectedRows() {
  const query = $('#search').value.toLowerCase();
  const category = $('#category').value;
  return rows.filter(row => {
    if (!matchesMode(row)) return false;
    if (category && row.category !== category) return false;
    const searchable = `${row.name} ${row.chains.join(' ')}`;
    return searchable.toLowerCase().includes(query);
  }).sort(compareRows);
}

function render() {
  const list = selectedRows();
  $('#count').textContent = `${list.length} RESULTS`;
$('#rows').innerHTML=list.map(r=>`<tr tabindex="0" data-slug="${esc(r.slug)}"><td>${String(r.rank).padStart(3,'0')}</td><td>${esc(r.name)}<small>${esc(r.category)} · ${esc(r.chains[0])}</small></td><td>${money(r.tvl_usd)}</td><td class="${r.change_7d>=0?'up':'down'}">${r.change_7d===null?'N/A':(r.change_7d>0?'+':'')+r.change_7d.toFixed(2)+'%'}</td><td>${r.candidate?money(r.implied_value_usd):'Reference · 1*'}</td><td><small>${!r.candidate?'REFERENCE':r.watch?'CANDIDATE / WATCHLIST':'CANDIDATE / EXTENDED'} ↗</small></td></tr>`).join('')||'<tr><td colspan="6">No matches. Try another category or search.</td></tr>';
}
function detail(slug) {
  const r=rows.find(r=>r.slug===slug);
  if (!r) return;
  if (!r.candidate) {
    $('#detailbody').innerHTML = `<h1>${esc(r.name)}</h1><p>REFERENCE · ${esc(r.reason)}</p><p>1 is a sorting placeholder, not a dollar valuation. No candidate range is assigned. Peer calibration remains unchanged.</p><h2>Research steps, not a launch recommendation</h2><ol>${r.farm_steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>`;
    $('#detail').showModal();
    return;
  }
$('#detailbody').innerHTML=`<small>PROTOCOL DOSSIER / GLOBAL RANK ${r.rank}</small><h1>${esc(r.name)}</h1><p>${esc(r.category)} · ${esc(r.chains.join(', '))} · ${r.recorded?'Token recorded':'No token recorded in this snapshot'}</p><div class="range">${money(r.implied_value_usd)} <small>IMPLIED MARKET CAP</small></div><p>Scenario range ${money(r.low)} – ${money(r.high)}. Assumed 0.5×–1.8× uncertainty; not a statistical confidence interval.</p><h2>Trace the estimate</h2><p><code>${money(r.tvl_usd)} TVL × ${r.base.toFixed(3)} peer multiple × ${r.growth.toFixed(3)} growth × ${r.maturity.toFixed(3)} maturity</code></p><p>${r.peer_count} category peers; fewer than 5 uses global median. Tracking age: ${r.days===null?'unknown':r.days+' days'}. Observed market cap: ${r.mcap_usd?money(r.mcap_usd):'not reported'}. Missing growth uses neutral 1.0; missing age uses 0.85.</p><h2>Small-budget research plan</h2><ol>${r.farm_steps.map(s=>`<li>${
esc(s)}
</li>`).join('')}</ol>`;
$('#detail').showModal();
$('#detailbody').innerHTML += `<p>CANDIDATE · ${r.watch?'Official watchlist':'Extended screen'} · ${esc(r.reason)}</p>`;
}
function selectMode(button) {
  mode = button.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach(candidate => {
    candidate.classList.toggle('active', candidate === button);
  });
  render();
}

document.querySelectorAll('[data-mode]').forEach(button => {
  button.onclick = () => selectMode(button);
});

for (const id of ['search', 'category', 'sort']) {
  const event = id === 'search' ? 'input' : 'change';
  $('#' + id).addEventListener(event, render);
}

function openRow(event) {
  const row = event.target.closest('[data-slug]');
  if (row) detail(row.dataset.slug);
}

$('#rows').onclick = openRow;
$('#rows').onkeydown = event => {
  if (event.key === 'Enter') openRow(event);
};
$('.close').onclick = () => $('#detail').close();
$('#model').onclick=()=>{
$('#detailbody').innerHTML='<h1>A model, not a forecast.</h1><p>All 758 sealed records are ranked by the same implied market-cap proxy. Recorded tokens remain separately filterable. Watchlist membership comes directly from the snapshot.</p><p>TVL × median circulating-market-cap/TVL of category peers × growth × maturity. Peer ratios are clipped to 0.05–3; categories with fewer than five usable peers use the global median.</p><p>Growth = 1 + clamp(7-day TVL change, −50, 50)/200. Maturity = 0.8 + 0.2 × min(tracking days/730, 1). Missing growth is neutral; missing listing date uses 0.85.</p><p>Limitations: TVL is not revenue; circulating cap is not FDV. Tracking age does not establish time without a token. No emission, supply, eligibility or reward schedule is available. Plans are category-based and require live verification before funds are used.</p>';
$('#detail').showModal()}
;
const showModelNotes = $('#model').onclick;
$('#model').onclick = () => {
  showModelNotes();
  $('#detailbody').innerHTML = '<h1>A model, not a forecast.</h1><p>Eligible candidates retain TVL × peer median × bounded growth × tracking maturity. The calibration pool includes positive recorded market caps and is unchanged.</p><p>Any nonempty symbol, gecko_id or market cap (including zero), CEX or bridge category is excluded. Wrapped and staking products are references. Official watchlist membership resolves protocol-versus-product ambiguity but never overrides hard token or bridge evidence.</p><p>Reference value 1 is only a sorting placeholder required by the board contract, not a dollar estimate. No reference scenario band is assigned. Watchlist membership does not boost candidate values.</p><p>Tracking age is not time without a token. Values are market-cap proxies, not FDV, launch probabilities or airdrop income.</p>';
};
render();
const params=new URLSearchParams(location.search);
if(params.has('early'))document.querySelector('[data-mode="early"]').click();
if(params.has('detail'))detail(rows.find(r=>r.watch).slug);
if(params.has('early')){
const note=document.createElement('p');
note.textContent='Candidates exclude wrapped assets and bridge references. Watchlist is a subset; no token record is not proof of a launch.';
note.style.color='#d4edaf';
document.querySelector('.filters').after(note);
}
