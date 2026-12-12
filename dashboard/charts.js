/* Every SVG mark uses snapshot peers or saved bootstrap estimates. */
(function(root) {
  const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function scaleCurve(result, selected) {
    const peers = result.peers;
    const records = peers.map(p => ({...p, value:p.mcap_usd}));
    if (selected) records.push({...selected, value:selected.conditional, selected:true});
    const logs = records.map(p => [Math.log10(p.tvl_usd), Math.log10(p.value)]);
    const xmin = Math.floor(Math.min(...logs.map(p=>p[0]))), xmax = Math.ceil(Math.max(...logs.map(p=>p[0])));
    const ymin = Math.floor(Math.min(...logs.map(p=>p[1]))), ymax = Math.ceil(Math.max(...logs.map(p=>p[1])));
    const x = log => 45 + (log-xmin)/(xmax-xmin)*490;
    const y = log => 165 - (log-ymin)/(ymax-ymin)*140;
    const choice = result.validation.value.filter(p=>p.retained).at(-1);
    const mask = choice.features.split(',').map(Number);
    const training = peers.map(p=>({...p,x:RadarModel.features(p, result.as_of),y:Math.log(p.mcap_usd)}));
    const model = RadarModel.fit(training,mask);
    const baseline = selected || peers[0];
    const line = Array.from({length:60},(_,i)=>{
      const log=xmin+(xmax-xmin)*i/59;
      const p={...baseline,tvl_usd:10**log};
      const predicted=RadarModel.predict(model,{x:RadarModel.features(p,result.as_of)})/Math.LN10;
      return `${i?'L':'M'}${x(log).toFixed(2)},${y(predicted).toFixed(2)}`;
    }).join(' ');
    let marks='';
    for(let i=xmin;i<=xmax;i++) marks+=`<text x="${x(i)}" y="184">10^${i}</text>`;
    for(let i=ymin;i<=ymax;i++) marks+=`<text x="2" y="${y(i)}">10^${i}</text>`;
    marks+=`<path class="fit-curve" d="${line}" fill="none" stroke="#e5b86b" stroke-width="2"/>`;
    marks+=records.map(p=>`<circle cx="${x(Math.log10(p.tvl_usd))}" cy="${y(Math.log10(p.value))}" r="${p.selected?6:3}" fill="${p.selected?'#ffda78':selected&&p.category===selected.category?'#76e2bc':'#54758f'}"><title>${escape(p.name)}</title></circle>`).join('');
    return `<svg class="scale-chart" viewBox="0 0 570 200" role="img" aria-label="Market cap versus TVL and fitted scale curve">${marks}<text x="180" y="198">TVL USD → / market cap USD ↑</text></svg><small>Gold line: shared Huber scale fit before category adjustment. Green: same category. Gold point: selected conditional value.</small>`;
  }
  function forest(rows) {
    const top = rows.slice(0,15), maximum = Math.max(...top.map(p=>p.high));
    const x = value => 260 + value/maximum*620;
    return '<section class="forest"><h3>Top 15 / bootstrap P25–P75 and point estimate</h3><svg viewBox="0 0 1100 440" role="img" aria-label="Top fifteen valuation intervals">'+top.map((p,i)=>{
      const y=25+i*27;
      return `<g><text x="8" y="${y+4}">${p.rank}. ${escape(p.name)}</text><line x1="${x(p.low)}" x2="${x(p.high)}" y1="${y}" y2="${y}" stroke="#62d9b3" stroke-width="5"/><circle cx="${x(p.implied_value_usd)}" cy="${y}" r="4" fill="#ffda78"/><text x="900" y="${y+4}">$${(p.low/1e6).toFixed(1)}–${(p.high/1e6).toFixed(1)}M</text></g>`;
    }).join('')+'</svg><p>200 fixed-seed refits; uncertainty conditional on selected features. These are not predictive intervals.</p></section>';
  }
  root.RadarCharts={scaleCurve,forest};
})(globalThis);
