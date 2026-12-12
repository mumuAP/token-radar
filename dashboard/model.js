/* Shared offline statistical engine. All fitted coefficients come from the snapshot.
Token status is cross-sectional: the 12-month hazard conversion is an assumption.
Missing exposures use the classifier training population, including each bootstrap. */
(function(root) {
	const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
	const mean = (a) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);
	const quant = (a, p) => [...a].sort((a, b) => a - b)[Math.min(a.length - 1, Math.floor(p * a.length))] ?? 0;
	const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
	const sigmoid = (z) => 1 / (1 + Math.exp(-clamp(z, -30, 30)));
	function random(seed = 41873) {
		return () => {
			seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
			return seed / 4294967296;
		};
	}
	function recorded(p) {
		return [
			p.symbol,
			p.gecko_id
		].some((v) => v !== null && v !== undefined && v !== "");
	}
	function features(p, asof) {
		return [
			1,
			(Math.log(Math.max(1, p.tvl_usd)) - 18) / 4,
			clamp(p.change_7d ?? 0, -100, 100) / 100,
			Math.min(10, Math.max(0, (Date.parse(asof) - Date.parse(p.listed_at ?? asof)) / 315576e5)) / 5
		];
	}
	function solve(a, b) {
		a = a.map((r, i) => [...r, b[i]]);
		let n = b.length;
		for (let k = 0; k < n; k++) {
			let j = k;
			for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[j][k])) j = i;
			[a[k], a[j]] = [a[j], a[k]];
			let d = a[k][k] || 1e-10;
			for (let c = k; c <= n; c++) a[k][c] /= d;
			for (let i = 0; i < n; i++) if (i !== k) {
				d = a[i][k];
				for (let c = k; c <= n; c++) a[i][c] -= d * a[k][c];
			}
		}
		return a.map((r) => r[n]);
	}
	function fit(data, mask, logistic = false) {
		let n = mask.length, b = Array(n).fill(0);
		b[0] = logistic ? 0 : mean(data.map((p) => p.y));
		for (let t = 0; t < 35; t++) {
			let a = Array.from({ length: n }, () => Array(n).fill(0)), z = Array(n).fill(0);
			for (const p of data) {
				let x = mask.map((i) => p.x[i]), pred = dot(x, b), w, target;
				if (logistic) {
					let q = sigmoid(pred);
					w = Math.max(.01, q * (1 - q));
					target = pred + (p.y - q) / w;
				} else {
					let e = p.y - pred;
					w = Math.min(1, 1.35 / Math.max(1e-9, Math.abs(e)));
					target = p.y;
				}
				for (let i = 0; i < n; i++) {
					z[i] += w * x[i] * target;
					for (let j = 0; j < n; j++) a[i][j] += w * x[i] * x[j];
				}
			}
			for (let i = 0; i < n; i++) a[i][i] += i ? 2 : 1e-8;
			let next = solve(a, z), delta = mean(next.map((v, i) => Math.abs(v - b[i])));
			b = next;
			if (delta < 1e-6) break;
		}
		return {
			b,
			mask,
			logistic
		};
	}
	function predict(m, p) {
		let v = dot(m.mask.map((i) => p.x[i]), m.b);
		return m.logistic ? sigmoid(v) : v;
	}
	function categoryFit(data, m) {
		let c = {};
		for (const p of data) {
			let r = c[p.category] ?? (c[p.category] = []);
			r.push(p.y - predict(m, p));
		}
		return Object.fromEntries(Object.entries(c).map(([k, a]) => [k, mean(a) * a.length / (a.length + 12)]));
	}
	function cv(data, mask, logistic, category = false, ordered = false) {
		let sorted = [...data].sort((a, b) => String(a.listed_at).localeCompare(String(b.listed_at)) || a.slug.localeCompare(b.slug)), out = [];
		for (let i = 0; i < sorted.length; i++) {
			if (ordered && i < Math.max(15, Math.floor(sorted.length * .5))) continue;
			let train = ordered
				? sorted.filter((p) => Date.parse(p.listed_at) < Date.parse(sorted[i].listed_at))
				: sorted.filter((_, j) => j !== i);
			if (train.length < 15) continue;
			let m = fit(train, mask, logistic), c = category ? categoryFit(train, m) : {};
			let p = sorted[i], v = predict(m, p) + (c[p.category] ?? 0);
			out.push({
				y: p.y,
				v,
				slug: p.slug
			});
		}
		return out;
	}
	function metrics(a, logistic) {
		if (!logistic) return { error: Math.exp(mean(a.map((p) => Math.abs(p.y - p.v)))), median: Math.exp(quant(a.map(p => Math.abs(p.y - p.v)), .5)), n: a.length };
		let pos = a.filter((p) => p.y), neg = a.filter((p) => !p.y), wins = 0;
		for (const p of pos) for (const n of neg) wins += p.v > n.v ? 1 : p.v === n.v ? .5 : 0;
		return {
			brier: mean(a.map((p) => (p.y - p.v) ** 2)),
			auc: wins / Math.max(1, pos.length * neg.length)
		};
	}
	function select(data, logistic) {
		let mask = logistic ? [0] : [0, 1], table = [], best;
		for (const candidate of [
			mask,
			...logistic ? [
				[0, 1],
				[
					0,
					1,
					2
				],
				[
					0,
					1,
					3
				],
				[
					0,
					1,
					2,
					3
				]
			] : [
				[
					0,
					1,
					2
				],
				[
					0,
					1,
					3
				],
				[
					0,
					1,
					2,
					3
				]
			],
			[...mask, 4]
		]) {
			let loo = cv(data, candidate, logistic), order = cv(data, candidate, logistic, false, true), l = metrics(loo, logistic), o = metrics(order, logistic), key = logistic ? "brier" : "error";
			let keep = !candidate.includes(4) && (!best || l[key] < best.l[key] && o[key] < best.o[key]);
			table.push({
				features: candidate.join(","),
				loo: l,
				cohort: o,
				retained: keep,
				placebo: candidate.includes(4)
			});
			if (keep) best = {
				mask: candidate,
				l,
				o,
				loo,
				order
			};
		}
		return {
			...best,
			table
		};
	}
	function eligibility(p, watch) {
		if (recorded(p)) return "Token record";
		if (/^(CEX|.*Bridge)$/.test(p.category ?? "")) return "Exchange / bridge";
		if (watch.includes(p.slug)) return "Watchlist";
		if (/Liquid Staking|Liquid Restaking|Restaked BTC/.test(p.category ?? "") || /\b(wrapped|staked|staking)\b/i.test(p.name)) return "Asset / staking product";
		if (/\s+v?\d+(\.\d+)?$/i.test(p.name)) return "Versioned product";
		return "Off-list";
	}
	// Category log-odds offsets are fitted only on the training fold.
	function categoryClassifier(data, mask, penalty) {
		const model = fit(data, mask, true);
		const offsets = {};
		for (const category of new Set(data.map((p) => p.category))) {
			const group = data.filter((p) => p.category === category);
			let offset = 0;
			for (let iteration = 0; iteration < 30; iteration++) {
				let gradient = -penalty * offset;
				let curvature = penalty;
				for (const p of group) {
					const base = predict(model, p);
					const q = sigmoid(Math.log(base / (1 - base)) + offset);
					gradient += p.y - q;
					curvature += q * (1 - q);
				}
				const step = gradient / curvature;
				offset += step;
				if (Math.abs(step) < 1e-7) break;
			}
			offsets[category] = offset;
		}
		return {
			model,
			offsets
		};
	}
	function categoryProbability(model, p) {
		const base = predict(model.model, p);
		return sigmoid(Math.log(base / (1 - base)) + (model.offsets[p.category] ?? 0));
	}
	function categoryComparison(data, status) {
		const sorted = [...data].sort((a, b) => String(a.listed_at).localeCompare(String(b.listed_at)) || a.slug.localeCompare(b.slug));
		const table = [];
		let selected = null;
		let bestL = status.l.brier;
		let bestO = status.o.brier;
		for (const penalty of [
			2,
			8,
			32
		]) {
			const loo = [], cohort = [];
			for (let i = 0; i < sorted.length; i++) {
				const target = sorted[i];
				const training = sorted.filter((_, j) => j !== i);
				loo.push({
					y: target.y,
					v: categoryProbability(categoryClassifier(training, status.mask, penalty), target)
				});
				const earlier = sorted.filter((p) =>
					Date.parse(p.listed_at) < Date.parse(target.listed_at));
				if (i >= Math.max(15, Math.floor(sorted.length * .5)) && earlier.length >= 15) {
					cohort.push({
						y: target.y,
						v: categoryProbability(categoryClassifier(earlier, status.mask, penalty), target)
					});
				}
			}
			const l = metrics(loo, true), o = metrics(cohort, true);
			const retained = l.brier < bestL && o.brier < bestO;
			table.push({
				penalty,
				loo: l,
				cohort: o,
				retained,
				loo_n: loo.length,
				cohort_n: cohort.length
			});
			if (retained) {
				selected = penalty;
				bestL = l.brier;
				bestO = o.brier;
			}
		}
		return {
			selected,
			table
		};
	}
	// Deterministic disjoint development/calibration/audit assignment.
	// Neither calibration nor audit outcomes enter selection or fitting.
	function independentAudit(peers) {
		const ordered = [...peers].sort((a, b) => a.slug.localeCompare(b.slug));
		const shuffled = [...ordered], rng = random(91821);
		for (let i = shuffled.length - 1; i > 0; i--) {
			const j = Math.floor(rng() * (i + 1));
			[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
		}
		const first = Math.floor(shuffled.length * .6), second = Math.floor(shuffled.length * .8);
		const development = shuffled.slice(0, first), calibration = shuffled.slice(first, second), audit = shuffled.slice(second);
		const choice = select(development, false), model = fit(development, choice.mask);
		const residuals = calibration.map((p) => Math.abs(p.y - predict(model, p)));
		const radius = (level) => [...residuals].sort((a, b) => a - b)[Math.min(residuals.length - 1, Math.ceil((residuals.length + 1) * level) - 1)];
		const records = audit.map((p) => ({
			slug: p.slug,
			actual: p.y,
			predicted: predict(model, p)
		}));
		const radius50 = radius(.5), radius80 = radius(.8);
		const hits50 = records.filter((p) => Math.abs(p.actual - p.predicted) <= radius50).length;
		const hits80 = records.filter((p) => Math.abs(p.actual - p.predicted) <= radius80).length;
		return {
			development: development.map((p) => p.slug),
			calibration: calibration.map((p) => p.slug),
			audit: records,
			radius50,
			radius80,
			hits50,
			hits80,
			coverage50: hits50 / audit.length,
			coverage80: hits80 / audit.length,
			mask: choice.mask
		};
	}
	function run(snapshot, iterations = 200) {
		let rng = random(), data = snapshot.protocols.map((p) => ({
			...p,
			x: [...features(p, snapshot.as_of), rng() * 2 - 1],
			y: recorded(p) ? 1 : 0
		})), peers = data.filter((p) => p.mcap_usd > 0 && p.tvl_usd > 0).map((p) => ({
			...p,
			y: Math.log(p.mcap_usd)
		}));
		const odds = root.RadarOdds.train(snapshot);
		let value = select(peers, false), status = {table: odds.report.table, l: odds.report.cv, mask: [0]}, vm = fit(peers, value.mask);
		let catL = cv(peers, value.mask, false, true), catO = cv(peers, value.mask, false, true, true), category = metrics(catL, false).error < value.l.error && metrics(catO, false).error < value.o.error, offset = category ? categoryFit(peers, vm) : {};
		const classification = {selected: null, table: [], report: odds.report};
		const independent = independentAudit(peers);
		const flatError = ordered => {
			const errors = peers.flatMap(p => {
				const training = peers.filter(q => ordered ? Date.parse(q.listed_at) < Date.parse(p.listed_at) : q.slug !== p.slug);
				if (training.length < (ordered ? Math.floor(peers.length / 2) : 15)) return [];
				const ratio = quant(training.map(q => q.mcap_usd / q.tvl_usd), .5);
				return [{y: p.y, v: Math.log(p.tvl_usd * ratio)}];
			});
			return metrics(errors, false);
		};
		// Coverage uses an earlier half of held-out residuals to calibrate, a disjoint half to audit.
		let calibration = independent.calibration, audit = independent.audit, radius50 = independent.radius50, radius80 = independent.radius80;
		let rows = data.filter((p) => ["Watchlist", "Off-list"].includes(eligibility(p, snapshot.watchlist))).map((p) => {
			let conditional = Math.exp(predict(vm, p) + (offset[p.category] ?? 0)), q = odds.predict(p), age = Math.max(1, odds.predict.years(p)), prob = 1 - Math.pow(1 - q, 1 / age);
			return {
				...p,
				watch: snapshot.watchlist.includes(p.slug),
				family_token: data.some(q=>q.slug!==p.slug&&recorded(q)&&root.RadarOdds.familyStem(q.name)===root.RadarOdds.familyStem(p.name)),
				conditional,
				tracking_years: odds.predict.years(p),
				logit_contributions: odds.predict.explain(p),
				record_probability: q,
				probability: prob,
				implied_value_usd: Math.max(1, Math.round(conditional * prob)),
				samples: [],
				ranks: []
			};
		});
		for (let k = 0; k < iterations; k++) {
			let sample = (a) => Array.from({ length: a.length }, () => a[Math.floor(rng() * a.length)]), vp = sample(peers), m = fit(vp, value.mask), sd = sample(odds.data), sc = root.RadarOdds.fitRidgeLogistic(sd, snapshot.as_of, odds.report.groups), c = category ? categoryFit(vp, m) : {};
			let values = rows.map((p) => {
				let age = Math.max(1, sc.years(p)), v = Math.exp(predict(m, p) + (c[p.category] ?? 0)) * (1 - Math.pow(1 - sc(p), 1 / age));
				p.samples.push(v);
				return {
					p,
					v
				};
			}).sort((a, b) => b.v - a.v || a.p.slug.localeCompare(b.p.slug));
			values.forEach((r, i) => r.p.ranks.push(i + 1));
		}
		rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
		for (const p of rows) {
			const variants = {tvl_double: {...p, tvl_usd: p.tvl_usd * 2}, growth_plus_10pp: {...p, change_7d: (p.change_7d || 0) + 10}, age_plus_year: {...p, listed_at: new Date(Date.parse(snapshot.as_of) - (p.tracking_years + 1) * 31557600000).toISOString()}};
			p.sensitivity = Object.fromEntries(Object.entries(variants).map(([key, q]) => {
				q.x = features(q, snapshot.as_of);
				const years = Math.max(1, odds.predict.years(q));
				return [key, Math.round(Math.exp(predict(vm, q) + (offset[q.category] || 0)) * (1 - Math.pow(1 - odds.predict(q), 1 / years)))];
			}));
		}
		rows.forEach((p, i) => {
			p.rank = i + 1;
			p.low = Math.round(quant(p.samples, .25));
			p.high = Math.round(quant(p.samples, .75));
			p.rank_low = quant(p.ranks, .25);
			p.rank_high = quant(p.ranks, .75);
			p.value_samples = p.samples;
			p.rank_samples = p.ranks;
			delete p.samples;
			delete p.ranks;
			delete p.x;
			delete p.y;
		});
		return {
			rows,
			peers: peers.map(({ x, y, ...p }) => p),
			ledger: data.map((p) => ({
				slug: p.slug,
				name: p.name,
				category: p.category,
				tvl_usd: p.tvl_usd,
				reason: eligibility(p, snapshot.watchlist)
			})),
			validation: {
				value_summary: {loo: category ? metrics(catL, false) : value.l, walk_forward: category ? metrics(catO, false) : value.o, flat_loo: flatError(false), flat_walk_forward: flatError(true)},
				value: value.table,
				status: status.table,
				category,
				category_loo: metrics(catL, false),
				category_cohort: metrics(catO, false),
				error: category ? metrics(catL, false).error : value.l.error,
				...status.l,
				classification,
				independent,
				coverage50: independent.coverage50,
				coverage80: independent.coverage80,
				calibration_n: calibration.length,
				audit_n: audit.length,
				radius50,
				radius80,
				retained: value.mask.length - 1 + status.mask.length - 1 + Number(category),
				iterations,
				scale_slope: vm.b[value.mask.indexOf(1)] / 4
			}
		};
	}
	root.RadarModel = {
		run,
		fit,
		predict,
		random,
		features,
		recorded,
		eligibility,
		metrics,
		select,
		independentAudit,
		categoryClassifier,
		categoryProbability,
		categoryComparison
	};
})(globalThis);
