(function(root) {
	const rates = {
		Ethereum: 2.5,
		Arbitrum: .08,
		Optimism: .06,
		Base: .03,
		Polygon: .02,
		Solana: .01,
		BSC: .08, Binance: .08, Avalanche: .05, Linea: .10,
		'zkSync Era': .10, Scroll: .10, Mantle: .03, Blast: .05,
		Tron: 2, Sui: .02, Aptos: .02, 'Hyperliquid L1': .05
	};
	function plan(p, capital = 5000, share = .07) {
		let chain = [...p.chains].sort((a, b) => (rates[a] ?? 3) - (rates[b] ?? 3) || a.localeCompare(b))[0] ?? "Unspecified", gas = rates[chain] ?? 3;
		const complex = /Dex|AMM|Lending|CDP|Basis|Derivatives/i.test(p.category);
		const transactions = complex ? 11 : 7;
		const funding = /^(Ethereum|Arbitrum|Optimism|Base|Polygon|Solana|BSC|Binance)$/.test(chain) ? 0 : 5;
		let fees = gas * transactions + funding, opportunity = capital * .04 * 90 / 365, expected = p.implied_value_usd * share * capital / (capital + p.tvl_usd), net = expected - fees - opportunity;
		const actions = [
			[/Dex|AMM/i, 'swap then add matched liquidity; inspect slippage and impermanent loss'],
			[/Lending|CDP/i, 'supply collateral; borrow at most 10%, keep health factor above 2; repay before withdrawal'],
			[/Risk Curator|Onchain Capital Allocator|Yield/i, 'deposit into a reviewed vault; inspect allocation weekly'],
			[/Basis Trading/i, 'open a small hedged basis position; close both legs together'],
			[/Derivatives/i, 'open and close a small unleveraged position after checking funding'],
			[/RWA/i, 'check investor eligibility, subscribe and hold through the redemption window'],
			[/Chain/i, 'test a native transfer and supported app; check finality and validator risk'],
			[/Payments/i, 'test a small payment and refund; verify recipient and settlement risk'],
			[/Indexes/i, 'inspect index weights, buy a small basket and test redemption; review concentration'],
			[/.*/, 'test a supported deposit and withdrawal before committing the remaining budget']
		];
		const action = actions.find(([rule]) => rule.test(p.category || ''))[1];
		// Net(C)=A*C/(TVL+C)-fees-r*C; return the lower positive root.
		const r = .04 * 90 / 365, a = p.implied_value_usd * share;
		const b = r * p.tvl_usd + fees - a, discriminant = b * b - 4 * r * fees * p.tvl_usd;
		const breakEven = b < 0 && discriminant >= 0 ? 2 * fees * p.tvl_usd / (-b + Math.sqrt(discriminant)) : null;
		let steps = [
			[
				`Verify domain and eligibility; TVL $${Math.round(p.tvl_usd).toLocaleString('en')}, ${p.listed_at ? p.tracking_years.toFixed(1)+'y tracked' : 'date missing; median age estimated'}`,
				0,
				20 + (complex ? 10 : 0) + Math.min(10, p.chains.length),
				0
			],
			[
				`Funding / bridge: ${p.chains.length - 1} other chains; ${rates[chain] == null ? 'default gas assumption $3' : 'assumed gas $'+gas}; verify route`,
				gas + funding,
				10 + (funding ? 10 : 0),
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
				gas * (complex ? 4 : 2),
				complex ? 25 : 15,
				complex ? 4 : 2
			],
			[
				`Review weekly: snapshot 7d TVL ${Number(p.change_7d || 0).toFixed(1)}%; ${p.change_7d < 0 ? 'outflow risk' : 'growth is not promised'}; check strategy and receipts`,
				0,
				10,
				0
			],
			[
				"Recheck eligibility and liquidity after 60 days",
				gas,
				10,
				1
			],
			[
				"Exit by day 90, or earlier if TVL falls below half the snapshot; revoke approvals",
				gas * (complex ? 4 : 2),
				15,
				complex ? 4 : 2
			]
		];
		const hours = steps.reduce((sum, step) => sum + step[2], 0) / 60;
		const verdict = net > 0 && net / hours >= 20 ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
		const reason = `${verdict}: reward $${expected.toFixed(2)} - fees $${fees.toFixed(2)} - carry $${opportunity.toFixed(2)} = net $${net.toFixed(2)}, $${(net/hours).toFixed(2)}/hour; threshold $20/hour.`;
		steps[steps.length - 1][0] += '. ' + reason;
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
			steps, reason, transactions, funding,
			probability: p.probability,
			per_hour: net / hours,
			verdict: net > 0 && net / hours >= 20 ? "FARM" : net > 0 ? "THIN" : "SKIP",
			break_even_capital: breakEven,
			hourly_threshold: 20,
			break_even_share: (fees + opportunity) * (capital + p.tvl_usd) / (p.implied_value_usd * capital),
			farm_steps: steps.map(([s, c, m, n]) => `${p.name} / ${p.category ?? "Other"} on ${chain}: ${s}. Assumed fee $${c.toFixed(2)}, ${m} minutes, ${n} transactions. Capital $${capital}; modeled value $${p.implied_value_usd}. Conditional research workflow; no reward promised.`)
		};
	}
	root.RadarFarm = {
		plan,
		rates
	};
})(globalThis);
