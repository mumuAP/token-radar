(function(root) {
	const rates = {
		Ethereum: 2.5,
		Arbitrum: .08,
		Optimism: .06,
		Base: .03,
		Polygon: .02,
		Solana: .01,
		BSC: .08
	};
	function plan(p, capital = 1e3, share = .01) {
		let chain = [...p.chains].sort((a, b) => (rates[a] ?? 1) - (rates[b] ?? 1) || a.localeCompare(b))[0] ?? "Unknown", gas = rates[chain] ?? 1, fees = gas * 9, opportunity = capital * .04 * 90 / 365, expected = p.implied_value_usd * share * capital / Math.max(capital, p.tvl_usd), net = expected - fees - opportunity, hours = 1.5;
		let action = /Lending/i.test(p.category ?? "") ? "supply a supported asset without borrowing" : /Dex|AMM/i.test(p.category ?? "") ? "test a small swap and inspect slippage" : "inspect supported deposit or usage and test withdrawal";
		let steps = [
			[
				"Verify official domain, audits and eligibility",
				0,
				20,
				0
			],
			[
				"Quote funding route; avoid bridges with unknown costs",
				gas,
				10,
				1
			],
			[
				"Approve only the planned amount",
				gas,
				10,
				1
			],
			[
				`If supported, ${action}`,
				gas * 2,
				15,
				2
			],
			[
				"Review position and receipts after 30 days",
				gas,
				10,
				1
			],
			[
				"Recheck eligibility and liquidity after 60 days",
				gas,
				10,
				1
			],
			[
				"Exit by day 90 and revoke approvals",
				gas * 3,
				15,
				3
			]
		];
		return {
			chain,
			gas,
			capital,
			share,
			fees,
			opportunity,
			expected,
			net,
			hours,
			per_hour: net / hours,
			verdict: net > 20 ? "Farm now" : net > 0 ? "Marginal" : "Skip",
			break_even_share: (fees + opportunity) * Math.max(capital, p.tvl_usd) / (p.implied_value_usd * capital),
			farm_steps: steps.map(([s, c, m, n]) => `${p.name} / ${p.category ?? "Other"} on ${chain}: ${s}. Assumed fee $${c.toFixed(2)}, ${m} minutes, ${n} transactions. Capital $${capital}; modeled value $${p.implied_value_usd}. Conditional research workflow; no reward promised.`)
		};
	}
	root.RadarFarm = {
		plan,
		rates
	};
})(globalThis);
