/* Snapshot charts: every mark corresponds to a record, estimate or explicit scenario. */
(function() {
	const palette = [
		"#5ee3bc",
		"#83b6ff",
		"#f2c67c",
		"#dc9de7",
		"#ff9a95",
		"#c7dc90"
	];
	const categories = [...new Set(result.peers.map((p) => p.category))].sort();
	const color = (p) => palette[Math.max(0, categories.indexOf(p.category)) % palette.length];
	function svg(title, marks, height = 290) {
		return `<article class="chart"><h3>${title}</h3><svg viewBox="0 0 620 ${height}" style="height:${height}px">${marks}</svg></article>`;
	}
	function scaleChart(candidates = false) {
		const peers = candidates ? rows.map((p) => ({
			...p,
			mcap_usd: p.implied_value_usd
		})) : result.peers;
		const lx = peers.map((p) => Math.log10(p.tvl_usd)), ly = peers.map((p) => Math.log10(p.mcap_usd));
		const xmin = Math.floor(Math.min(...lx)), xmax = Math.ceil(Math.max(...lx));
		const ymin = Math.floor(Math.min(...ly)), ymax = Math.ceil(Math.max(...ly));
		const x = (t) => 50 + (Math.log10(t) - xmin) / (xmax - xmin) * 545;
		const y = (t) => 250 - (Math.log10(t) - ymin) / (ymax - ymin) * 220;
		let marks = "";
		const canvas = document.createElement("canvas");
		canvas.width = 600;
		canvas.height = 260;
		const ctx = canvas.getContext("2d"), image = ctx.createImageData(600, 260);
		const points = peers.map((p) => ({
			x: x(p.tvl_usd),
			y: y(p.mcap_usd),
			c: Math.max(0, categories.indexOf(p.category)) % 6
		}));
		const colors = [
			[
				40,
				210,
				170
			],
			[
				90,
				130,
				245
			],
			[
				230,
				170,
				60
			],
			[
				190,
				90,
				210
			],
			[
				230,
				90,
				80
			],
			[
				160,
				200,
				65
			]
		];
		for (let yy = 0; yy < 260; yy++) for (let xx = 0; xx < 600; xx++) {
			const weights = Array(6).fill(0);
			for (const point of points) {
				const d = ((xx - point.x) ** 2 + (yy - point.y) ** 2) / 800;
				if (d < 18) weights[point.c] += Math.exp(-d);
			}
			const total = weights.reduce((a, b) => a + b, 0), alpha = 1 - Math.exp(-total * .7), i = (yy * 600 + xx) * 4;
			for (let k = 0; k < 3; k++) image.data[i + k] = Math.round((1 - alpha) * [
				18,
				31,
				49
			][k] + alpha * weights.reduce((sum, w, j) => sum + w * colors[j][k], 0) / Math.max(total, 1e-10));
			image.data[i + 3] = 255;
		}
		ctx.putImageData(image, 0, 0);
		marks += "<image href=\"" + canvas.toDataURL() + "\" x=\"0\" y=\"0\" width=\"600\" height=\"260\"/>";
		marks += "<text x=\"55\" y=\"12\">Category density shading · Gaussian bandwidth 20 screen units</text>";
		for (let k = xmin; k <= xmax; k++) marks += `<path d="M${x(10 ** k)} 20V250" stroke="#304053"/><text x="${x(10 ** k)}" y="275">10^${k}</text>`;
		for (let k = ymin; k <= ymax; k++) marks += `<path d="M50 ${y(10 ** k)}H600" stroke="#304053"/><text x="2" y="${y(10 ** k)}">10^${k}</text>`;
		for (const p of peers) marks += `<circle cx="${x(p.tvl_usd)}" cy="${y(p.mcap_usd)}" r="4" fill="${color(p)}"><title>${esc(p.name)}: TVL ${money(p.tvl_usd)}, cap ${money(p.mcap_usd)}</title></circle>`;
		return svg(`${peers.length} ${candidates ? "modeled candidates" : "observed token references"} · log TVL × log value`, marks);
	}
	function forest(list, kind = "value") {
		list = list.slice(0, 14);
		let marks = "";
		const max = Math.max(...list.map((p) => kind === "value" ? p.high : p.rank_high));
		const x = (n) => 205 + n / max * 380;
		list.forEach((p, i) => {
			const y = 16 + i * 19, lo = kind === "value" ? p.low : p.rank_low, hi = kind === "value" ? p.high : p.rank_high, mid = kind === "value" ? p.implied_value_usd : p.rank;
			marks += `<text x="4" y="${y + 4}">${esc(p.name.slice(0, 27))}</text><path d="M${x(lo)} ${y}H${x(hi)}" stroke="${color(p)}" stroke-width="5"/><circle cx="${x(mid)}" cy="${y}" r="3" fill="white"><title>${esc(p.name)}: ${lo}–${hi}</title></circle>`;
		});
		return svg(`Candidate ${kind} · P25–P75 refit uncertainty`, marks);
	}
	function auditChart() {
		const a = v.independent.audit;
		const low = Math.min(...a.flatMap((p) => [p.actual, p.predicted - v.independent.radius80]));
		const high = Math.max(...a.flatMap((p) => [p.actual, p.predicted + v.independent.radius80]));
		const y = (n) => 260 - (n - low) / (high - low) * 240;
		let marks = "";
		a.forEach((p, i) => {
			const x = 20 + i * 580 / a.length;
			marks += `<path d="M${x} ${y(p.predicted - v.independent.radius80)}V${y(p.predicted + v.independent.radius80)}" stroke="#517ca5" stroke-width="8"/><path d="M${x} ${y(p.predicted - v.independent.radius50)}V${y(p.predicted + v.independent.radius50)}" stroke="#5ee3bc" stroke-width="4"/><circle cx="${x}" cy="${y(p.actual)}" r="3" fill="#ffcd93"><title>${esc(p.slug)} held-out actual ${money(Math.exp(p.actual))}</title></circle>`;
		});
		return svg(`Independent audit · ${a.length} targets / 50% & 80% log-cap bands`, marks);
	}
	function heatmap(p) {
		let marks = "";
		const capitals = [
			100,
			250,
			500,
			1e3,
			2e3,
			5e3,
			1e4
		];
		const shares = [
			.001,
			.005,
			.01,
			.02,
			.05,
			.1,
			.2
		];
		shares.forEach((share, i) => {
			marks += `<text x="2" y="${42 + i * 34}">${pct(share)}</text>`;
			capitals.forEach((capital, j) => {
				const f = RadarFarm.plan(p, capital, share), x = 60 + j * 78, y = 22 + i * 34;
				marks += `<rect x="${x}" y="${y}" width="75" height="31" fill="${f.net >= 0 ? "#205b50" : "#633944"}"/><text x="${x + 5}" y="${y + 20}">${money(f.net)}</text>`;
			});
		});
		capitals.forEach((c, j) => marks += `<text x="${60 + j * 78}" y="15">$${c}</text>`);
		return svg(`${esc(p.name)} · net dollars / assumed allocation × capital`, marks);
	}
	const container = document.createElement("section");
	container.className = "charts";
	$("content").after(container);
	function update() {
		const list = shown.filter((p) => p.implied_value_usd);
		container.innerHTML = scaleChart() + forest(list.length ? list : rows) + auditChart() + scaleChart(true);
		container.innerHTML += distribution(list.length ? list : rows, "value_samples") + distribution(list.length ? list : rows, "rank_samples") + peerLedger();
		if (tab === "model") container.innerHTML = scaleChart() + auditChart();
	}
	function distribution(list, key) {
		const canvas = document.createElement("canvas");
		canvas.width = 600;
		canvas.height = 180;
		const ctx = canvas.getContext("2d");
		const image = ctx.createImageData(600, 180);
		const source = list.slice(0, 60);
		const samples = source.flatMap((p) => p[key] ?? []);
		const log = key === "value_samples";
		const transform = (x) => log ? Math.log(Math.max(1, x)) : x;
		const low = Math.min(...samples.map(transform)), high = Math.max(...samples.map(transform));
		const bandwidth = (high - low) / 35;
		for (let x = 0; x < 600; x++) {
			const value = low + (high - low) * x / 599;
			for (let y = 0; y < 180; y++) {
				const row = source[Math.floor(y * source.length / 180)];
				const a = row?.[key] ?? [];
				let density = 0;
				for (const sample of a) {
					const z = (transform(sample) - value) / bandwidth;
					density += Math.exp(-.5 * z * z);
				}
				density = Math.min(1, density / Math.max(1, a.length) * 4);
				const i = (y * 600 + x) * 4;
				image.data[i] = Math.round(17 + 230 * density);
				image.data[i + 1] = Math.round(31 + 150 * Math.sqrt(density));
				image.data[i + 2] = Math.round(48 + 120 * (1 - density) * Math.sqrt(density));
				image.data[i + 3] = 255;
			}
		}
		ctx.putImageData(image, 0, 0);
		return "<article class=\"chart\"><h3>" + (log ? "Valuation" : "Rank") + " bootstrap distribution / " + source.length + " candidates × 200 draws</h3><img style=\"width:100%;height:180px\" src=\"" + canvas.toDataURL() + "\"><p>Rows: current rank order. Columns: " + (log ? "log dollars" : "rank") + " " + (log ? money(Math.exp(low)) : low) + " to " + (log ? money(Math.exp(high)) : high) + ". Gaussian display smoothing: range / 35; brighter = more refits.</p></article>";
	}
	function peerLedger() {
		const peers = [...result.peers].sort((a, b) => b.mcap_usd - a.mcap_usd);
		return "<section class=\"peer-ledger\"><h3>Observed pricing ledger · all " + peers.length + " positive-cap references / TVL, market cap, ratio</h3><div>" + peers.map((p) => "<p><b>" + esc(p.name) + "</b><span>" + money(p.tvl_usd) + " / " + money(p.mcap_usd) + " / " + (p.mcap_usd / p.tvl_usd).toFixed(2) + "×</span></p>").join("") + "</div></section>";
	}
	const originalRender = render;
	render = function() {
		originalRender();
		update();
	};
	const originalDetail = detail;
	detail = function(slug) {
		originalDetail(slug);
		const p = rows.find((p) => p.slug === slug);
		if (p) {
			const panel = document.createElement("section");
			panel.className = "charts";
			panel.innerHTML = forest(rows.filter((q) => q.category === p.category).length > 2 ? rows.filter((q) => q.category === p.category) : rows) + heatmap(p) + scaleChart() + scaleChart(true);
			panel.innerHTML += distribution(rows, "value_samples") + distribution(rows, "rank_samples") + peerLedger();
			$("detailbody").append(panel);
		}
	};
	update();
})();

for (const id of ["search", "category", "chain", "verdict", "sort"]) document.getElementById(id).oninput = () => render();
