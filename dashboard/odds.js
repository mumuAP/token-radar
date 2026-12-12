/* Cross-sectional token records, never future launch labels. */
(function (root) {
  const excluded = /^(CEX|Bridge|Canonical Bridge|Cross Chain Bridge|Liquid Staking|Liquid Restaking|Restaked BTC)$/;
  const label = p => Number(p.symbol != null || p.gecko_id != null);
  const mean = xs => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] || 1;
  function familyStem(name) {
    return String(name).toLowerCase().replace(/\bv?\d+(?:\.\d+)*\b/g, ' ')
      .replace(/\b(finance|protocol|labs|dao|swap|exchange)\b/g, ' ')
      .trim().split(/[^a-z0-9]+/)[0];
  }
  function age(p, asof) {
    return (Date.parse(asof) - Date.parse(p.listed_at)) / 31557600000;
  }
  // All label-derived features use this training population only.
  function encoder(training, asof) {
    const years = median(training.map(p => age(p, asof)).filter(Number.isFinite));
    const trackedYears = p => {
      const observed = age(p, asof);
      if (Number.isFinite(observed)) return Math.max(0, observed);
      const peers = training.filter(q => q.category === p.category)
        .map(q => age(q, asof)).filter(Number.isFinite);
      return Math.max(0, peers.length >= 5 ? median(peers) : years);
    };
    const categories = [...new Set(training.map(p => p.category))].sort();
    const families = new Map(), members = new Map();
    let totalLabels = 0;
    for (const p of training) {
      const stem = familyStem(p.name), y = label(p);
      const f = families.get(stem) || [0, 0];
      f[0]++; f[1] += y; families.set(stem, f);
      const m = members.get(p.slug) || [0, 0];
      m[0]++; m[1] += y; members.set(p.slug, m);
      totalLabels += y;
    }
    return p => {
      const own = members.get(p.slug) || [0, 0];
      const prior = (totalLabels - own[1] + 1) / (training.length - own[0] + 2);
      const stem = familyStem(p.name);
      const family = families.get(stem) || [0, 0];
      const count = stem ? family[0] - own[0] : 0;
      // Missingness is not a feature; the same imputed exposure feeds hazard.
      let noise = 2166136261;
      for (const c of p.slug) noise = Math.imul(noise ^ c.charCodeAt(0), 16777619);
      return {
        base: [1], tvl: [Math.log10(Math.max(1, p.tvl_usd)) - 7],
        age: [Math.log1p(trackedYears(p))],
        growth: [Math.max(-50, Math.min(50, p.change_7d || 0)) / 50],
        category: categories.map(c => Number(c === p.category)),
        version: [Number(/\bv?\d+(?:\.\d+)*\b/i.test(p.name))],
        family: [count ? (family[1] - own[1]) / count : prior, Number(count > 0)],
        chains: [Math.log1p(p.chains?.length || 0)], noise: [(noise >>> 0) / 4294967296 - .5]
      };
    };
  }
  function fitRidgeLogistic(training, asof, groups) {
    const encode = encoder(training, asof);
    const vector = p => { const encoded = encode(p); return groups.flatMap(g => encoded[g]); };
    const data = training.map(p => ({x: vector(p), y: label(p)}));
    const model = root.RadarModel.fit(data, data[0].x.map((_, i) => i), true);
    const predict = p => root.RadarModel.predict(model, {x: vector(p)});
    predict.years = p => Math.expm1(encode(p).age[0]);
    predict.explain = p => {
      const encoded = encode(p); let index = 0;
      return Object.fromEntries(groups.map(g => [g, encoded[g].reduce((s, v) => s + v * model.b[index++], 0)]));
    };
    return predict;
  }
  // Entire held-out folds are absent from both family rates and fitted coefficients.
  function validate(data, asof, groups, ordered) {
    const eligible = ordered ? data.filter(p => Number.isFinite(Date.parse(p.listed_at))) : data;
    const sorted = [...eligible].sort((a, b) => ordered
      ? Date.parse(a.listed_at) - Date.parse(b.listed_at) || a.slug.localeCompare(b.slug)
      : a.slug.localeCompare(b.slug));
    const output = [];
    for (let fold = ordered ? 5 : 0; fold < 10; fold++) {
      const test = sorted.filter((p, i) => ordered
        ? Math.floor(i * 10 / sorted.length) === fold : i % 10 === fold);
      const cutoff = Math.min(...test.map(p => Date.parse(p.listed_at)));
      const training = sorted.filter((p, i) => ordered
        ? Date.parse(p.listed_at) < cutoff : i % 10 !== fold);
      if (!test.length || training.length < 20) continue;
      const predict = fitRidgeLogistic(training, asof, groups);
      const prior = mean(training.map(label));
      for (const p of test) output.push({y: label(p), v: predict(p), baseline: prior});
    }
    if (!output.length) throw new Error('No eligible validation observations');
    return {...root.RadarModel.metrics(output, true), n: output.length,
      baseline_brier: mean(output.map(p => (p.y - p.baseline) ** 2))};
  }
  function train(snapshot) {
    const data = snapshot.protocols.filter(p => !excluded.test(p.category));
    let groups = ['base'];
    let cv = validate(data, snapshot.as_of, groups, false);
    let cohort = validate(data, snapshot.as_of, groups, true);
    const baseline = {cv, cohort};
    const table = [];
    for (const group of ['tvl', 'age', 'growth', 'category', 'version', 'family', 'chains', 'noise']) {
      const candidate = [...groups, group];
      const next = validate(data, snapshot.as_of, candidate, false);
      const forward = validate(data, snapshot.as_of, candidate, true);
      const retained = next.brier < cv.brier && forward.brier < cohort.brier;
      table.push({feature: group, cv: next, cohort: forward, retained});
      if (retained) { groups = candidate; cv = next; cohort = forward; }
    }
    const predict = fitRidgeLogistic(data, snapshot.as_of, groups);
    return {predict, data, report: {n: data.length, groups, cv, cohort, baseline, table}};
  }
  root.RadarOdds = {train, encoder, familyStem, fitRidgeLogistic, validate, excluded};
})(globalThis);
