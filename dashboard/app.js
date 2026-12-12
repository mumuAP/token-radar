/* V3 review guide: RadarCharts draws fitted evidence; RadarUI owns export
   safety and reconciliation. page.js renders the radar and full-page details.
   model.js and odds.js are the same engines used by the offline entry point. */
(function (root) {
  function csvCell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^\s*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }
  function reconcile(snapshot, rows) {
    const ranked = new Map(rows.map(p => [p.slug, p]));
    const groups = {};
    const ledger = snapshot.protocols.map(p => {
      let reason;
      if (ranked.has(p.slug)) reason = ranked.get(p.slug).watch ? 'Ranked watchlist' : 'Ranked beyond watchlist';
      else if (p.symbol != null || p.gecko_id != null) reason = p.mcap_usd > 0 ? 'Recorded token / priced' : 'Recorded token / no market cap';
      else if (p.category === 'CEX') reason = 'Exchange';
      else if (/Bridge/.test(p.category)) reason = 'Bridge';
      else if (/Liquid Staking|Liquid Restaking|Restaked BTC/.test(p.category)) reason = 'Liquid staking / restaking';
      else reason = 'Version / wrapped or staked product';
      groups[reason] = (groups[reason] || 0) + 1;
      return {...p, reason};
    });
    if (new Set(ledger.map(p => p.slug)).size !== snapshot.protocols.length) throw Error('Duplicate snapshot slug');
    if (Object.values(groups).reduce((a,b) => a+b, 0) !== snapshot.protocols.length) throw Error('Ledger mismatch');
    return {groups, ledger};
  }
  function compareRows(actual, expected) {
    const select = rows => rows.map(p => [p.slug, p.rank, p.implied_value_usd, p.low, p.high]);
    return JSON.stringify(select(actual)) === JSON.stringify(select(expected));
  }
  function assumptions(rates) {
    return '<details><summary>Complete gas assumptions and economic formula</summary>' +
      '<p>Expected reward = implied value × allocation × capital / (TVL + capital). Net = reward − transaction fees − capital × 4% × 90/365. FARM requires positive net and at least $20 per manual hour. No yield, slippage, tax or contract-loss allowance.</p>' +
      '<table><tr><th>Chain</th><th>Assumed USD per transaction</th></tr>' +
      Object.entries({...rates, 'All other chains': 3}).map(([chain,gas]) => `<tr><td>${chain}</td><td>$${gas.toFixed(2)}</td></tr>`).join('') + '</table></details>';
  }
  root.RadarUI = {csvCell, reconcile, compareRows, assumptions};
  if(typeof document!=='undefined')document.querySelector('footer').append(' Conditional research workflow; no reward promised.');
})(globalThis);
