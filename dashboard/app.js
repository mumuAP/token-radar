const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
})[c]);
const money = (n) => "$" + (Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + "B" : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n.toLocaleString("en", { maximumFractionDigits: 2 })), pct = (n) => (100 * n).toFixed(1) + "%";
const { snapshot, result } = window.RADAR;
let tab = "board", shown = [];
$("date").textContent = "SEALED / " + snapshot.as_of;
const v = result.validation, rows = result.rows;
const classificationMetrics = v.classification.table.find(t => t.penalty === v.classification.selected)?.loo ?? v;
$("stats").innerHTML = [
	[v.error.toFixed(2) + "×", "LOO geometric absolute error"],
	[pct(v.coverage50) + " / " + pct(v.coverage80), "50% / 80% residual coverage"],
	[classificationMetrics.brier.toFixed(3) + " / " + classificationMetrics.auc.toFixed(3), "Token-record CV Brier / AUC"],
	[v.retained + " + category", "Numeric terms; placebo diagnostic"],
	[rows.filter((p) => p.farm.verdict === "Farm now").length, "Farm now · assumed budget"],
	[rows.filter((p) => p.watch).length + "/" + snapshot.watchlist.length, "Official watchlist coverage"]
].map(([a, b]) => `<div class="card"><strong>${a}</strong><span>${b}</span></div>`).join("");
let groups = {};
result.ledger.forEach((p) => groups[p.reason] = (groups[p.reason] ?? 0) + 1);
$("flow").innerHTML = Object.entries(groups).map(([a, b]) => `<div style="flex:${b}">${esc(a)}<br><b>${b}</b></div>`).join("");
$("exclusions").textContent = "All " + result.ledger.length + " records accounted for. Largest excluded: " + result.ledger.filter((p) => !["Watchlist", "Off-list"].includes(p.reason)).sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 5).map((p) => p.name + " (" + p.reason + ")").join(" · ");
for (const [id, values] of [["category", rows.map((p) => p.category ?? "Other")], ["chain", rows.flatMap((p) => p.chains)]]) $("" + id).innerHTML += [...new Set(values)].sort().map((s) => `<option>${esc(s)}</option>`).join("");
function table(headers, body) {
	return `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table>`;
}
function render() {
	let source = tab === "board" ? rows : tab === "peers" ? result.peers : result.ledger;
	shown = source.filter((p) => (p.name + " " + p.slug).toLowerCase().includes($("search").value.toLowerCase()) && (!$("category").value || (p.category ?? "Other") === $("category").value) && (!$("chain").value || p.chains?.includes($("chain").value)) && (!$("verdict").value || p.farm?.verdict === $("verdict").value));
	shown.sort((a, b) => (b[$("sort").value] ?? b.farm?.[$("sort").value] ?? b.tvl_usd) - (a[$("sort").value] ?? a.farm?.[$("sort").value] ?? a.tvl_usd) || a.slug.localeCompare(b.slug));
	if (tab === "model") {
		$("content").innerHTML = `<div class="notes"><h2>Evidence, including the weak results</h2><p>Huber regression fits log market cap to normalized log TVL. Scale slope ${v.scale_slope.toFixed(3)}. Category residual shrinkage uses n/(n+12); retained only if both LOO and listing-order errors improve. Growth and tracking age receive the same ablation test. No protocol-specific pricing constants.</p><p>Logistic labels are existing token records, not future launches. The 12-month scenario assumes constant hazard: 1 − (1 − classification probability)^(1/max(1, tracked years)). This conversion has no future-label validation. Tracking age is not proven tokenless age.</p><p>Listing-date ordered splits use current snapshot features; these are cohort/order tests, NOT historical backtests. Feature selection and reported CV share folds: errors can be optimistic, and are not nested validation.</p>${table([
			"MODEL / FEATURES",
			"LOO",
			"COHORT / ORDER",
			"SELECTION"
		], [...v.value.map((t) => ({
			...t,
			type: "Value"
		})), ...v.status.map((t) => ({
			...t,
			type: "Token record"
		}))].map((t) => `<tr><td>${t.type}: ${t.features}${t.placebo ? " / placebo" : ""}</td><td>${JSON.stringify(t.loo)}</td><td>${JSON.stringify(t.cohort)}</td><td>${t.retained ? "Improved at selection stage" : "Rejected"}</td></tr>`).join(""))}<p>Feature keys: 0 intercept, 1 log TVL, 2 bounded 7-day change, 3 tracked years, 4 seeded noise. Category retained: ${v.category}.</p><p>200 seeded bootstrap refits give parameter-uncertainty P25–P75 and rank ranges, conditional on selected features. These are NOT predictive intervals. Separately, Development-only model selection and fitting precede disjoint calibration and audit sets of ${v.calibration_n} calibration and ${v.audit_n} audit cases; empirical coverage ${pct(v.coverage50)} / ${pct(v.coverage80)}. Neither calibration nor audit outcomes enter model selection or fitting. The audit denominator is the number of held-out positive-cap protocols. No coverage claim for unknown launch outcomes. Category classifier comparisons: ${esc(JSON.stringify(v.classification))}</p><p>Farm assumptions: $1,000 capital, 90 days, 1% modeled cap distributed pro rata to TVL, 4% annual T-bill opportunity rate; no yield credit. Nine transactions. Default unknown-chain gas $1/transaction. Gas is an assumption, not a live quote. Excludes slippage, bridge fees, tax and smart-contract losses.</p></div>`;
		return;
	}
	$("content").innerHTML = `<p>${shown.length} records · select a protocol for evidence</p>` + (tab === "board" ? table([
		"# / RANGE",
		"PROTOCOL",
		"TVL / 7D",
		"SCENARIO P",
		"VALUE / P25–P75",
		"NET / HOUR",
		"DECISION"
	], shown.map((p) => `<tr data-slug="${esc(p.slug)}"><td>${p.rank}<small>${p.rank_low}–${p.rank_high}</small></td><td><b>${esc(p.name)}</b><small>${p.watch ? "★ WATCHLIST · " : ""}${esc(p.category)} / ${esc(p.farm.chain)}</small></td><td>${money(p.tvl_usd)}<small>${(p.change_7d ?? 0).toFixed(2)}%</small></td><td>${pct(p.probability)}</td><td class="money">${money(p.implied_value_usd)}<small>${money(p.low)}–${money(p.high)}</small></td><td>${money(p.farm.per_hour)}</td><td>${p.farm.verdict}</td></tr>`).join("")) : table([
		"PROTOCOL",
		"CATEGORY",
		"TVL",
		tab === "peers" ? "RECORDED MCAP" : "DESTINATION"
	], shown.map((p) => `<tr data-slug="${esc(p.slug)}"><td>${esc(p.name)}</td><td>${esc(p.category)}</td><td>${money(p.tvl_usd)}</td><td>${tab === "peers" ? money(p.mcap_usd) : esc(p.reason)}</td></tr>`).join("")));
	document.querySelectorAll("[data-slug]").forEach((el) => el.onclick = () => detail(el.dataset.slug));
}
function detail(slug) {
	let p = rows.find((p) => p.slug === slug);
	if (!p) {
		let q = result.ledger.find((p) => p.slug === slug);
		$("detailbody").innerHTML = `<h2>${esc(q.name)}</h2><p>${esc(q.reason)} · TVL ${money(q.tvl_usd)}. Not assigned a candidate valuation.</p>`;
		$("detail").showModal();
		return;
	}
	let f = p.farm, peers = [...result.peers].sort((a, b) => (a.category === p.category ? -100 : 0) + Math.abs(Math.log(a.tvl_usd / p.tvl_usd)) - ((b.category === p.category ? -100 : 0) + Math.abs(Math.log(b.tvl_usd / p.tvl_usd)))).slice(0, 4);
	$("detailbody").innerHTML = `<p class="tag">RANK ${p.rank} / ${p.watch ? "WATCHLIST" : "OFF-LIST"} · ${esc(p.category)} · ${esc(f.chain)}</p><h2>${esc(p.name)} / ${money(p.implied_value_usd)}</h2><div class="grid"><section><h3>01 / Valuation bridge</h3><p>Snapshot TVL ${money(p.tvl_usd)} → conditional market cap ${money(p.conditional)} × scenario ${pct(p.probability)} = ${money(p.implied_value_usd)}.</p><p>Recorded-token classifier ${pct(p.record_probability)}. Bootstrap P25–P75 ${money(p.low)}–${money(p.high)}; rank ${p.rank_low}–${p.rank_high}.</p><h3>Scale sensitivity · fixed probability & category</h3><svg viewBox="0 0 500 160"><path d="M40 130 Q220 70 460 25" stroke="#5ee3bc" fill="none" stroke-width="3"/><text x="40" y="150" fill="white">½ TVL</text><text x="220" y="150" fill="white">Current</text><text x="420" y="150" fill="white">2× TVL</text><text x="45" y="110" fill="white">${money(p.implied_value_usd * Math.pow(.5, v.scale_slope))}</text><text x="350" y="20" fill="white">${money(p.implied_value_usd * Math.pow(2, v.scale_slope))}</text></svg><p>Curve schematic; endpoint values use fitted exponent. Does not refit classification probability.</p>${table([
		"NEAREST RECORDED PEER",
		"TVL",
		"MCAP"
	], peers.map((q) => `<tr><td>${esc(q.name)}</td><td>${money(q.tvl_usd)}</td><td>${money(q.mcap_usd)}</td></tr>`).join(""))}<h3>Allocation × capital sensitivity / net</h3>${table([
		"POOL SHARE",
		"$250",
		"$1,000",
		"$5,000"
	], [
		.005,
		.01,
		.02
	].map((s) => `<tr><td>${pct(s)}</td>${[
		250,
		1e3,
		5e3
	].map((c) => `<td>${money(RadarFarm.plan(p, c, s).net)}</td>`).join("")}</tr>`).join(""))}</section><section><h3>02 / ${f.verdict} · ${money(f.per_hour)} per hour</h3><p>Expected assumed reward ${money(f.expected)} − fees ${money(f.fees)} − T-bill carry ${money(f.opportunity)} = net ${money(f.net)} / ${f.hours} hours.</p><p>Break-even distribution share ${pct(f.break_even_share)}. Exit if TVL falls below ${money(p.tvl_usd * .5)}, withdrawal terms worsen, or quoted fees exceed budget. This is a research trigger, not live monitoring.</p>${table(["CONDITIONAL ACTION", "COST / TIME"], f.farm_steps.map((s, i) => `<tr><td>${i + 1}. ${esc(s.split(". Assumed")[0])}</td><td>${esc(s.split("Assumed fee ")[1].split(". Capital")[0])}</td></tr>`).join(""))}<p>Assumptions: nine transactions, gas ${money(f.gas)} each; principal $1,000 held 90 days; allocation 1%; T-bill 4%. Category-based actions are not verified live interfaces. Principal is at risk; rewards can be zero.</p></section></div>`;
	$("detail").showModal();
}
$("close").onclick = () => $("detail").close();
document.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => {
	tab = b.dataset.tab;
	render();
});
for (const id of [
	"search",
	"category",
	"chain",
	"verdict",
	"sort"
]) $(id).oninput = render;
function csvCell(value) {
	let text = String(value ?? "");
	// Preserve numeric negatives, but neutralize spreadsheet formulas in text.
	if (typeof value === "string" && /^[\s]*[=+@-]/.test(text)) text = "'" + text;
	return '"' + text.replaceAll('"', '""') + '"';
}
function download(kind) {
	let text = kind === "json" ? JSON.stringify(shown, null, 2) : ["slug,name,implied_value_usd,probability,net_per_hour", ...shown.map((p) => [
		p.slug,
		p.name,
		p.implied_value_usd,
		p.probability,
		p.farm?.per_hour
	].map(csvCell).join(","))].join("\n");
	let a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([text]));
	a.download = "signal." + kind;
	a.click();
	URL.revokeObjectURL(a.href);
}
$("csv").onclick = () => download("csv");
$("json").onclick = () => download("json");
render();
setTimeout(() => {
	try {
		const fresh = RadarModel.run(snapshot);
		window.RECALCULATED = fresh;
		let same = JSON.stringify(fresh.rows.map((p) => [
			p.slug,
			p.rank,
			p.implied_value_usd,
			p.low,
			p.high
		])) === JSON.stringify(rows.map((p) => [
			p.slug,
			p.rank,
			p.implied_value_usd,
			p.low,
			p.high
		]));
		let ordered = rows.every((p, i) => p.rank === i + 1 && (!i || p.implied_value_usd <= rows[i - 1].implied_value_usd));
		$("check").textContent = (same && ordered ? "✓" : "FAILED") + " Refit in this page = board values · " + rows.length + " unique candidates · continuous ranks · descending values · total " + money(rows.reduce((s, p) => s + p.implied_value_usd, 0));
	} catch (e) {
		$("check").textContent = "RECOMPUTATION FAILED: " + e.message;
	}
}, 30);
