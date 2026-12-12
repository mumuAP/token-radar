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
		// Snapshot evidence changes research priorities, never the economic budget.
		const deployment = p.chains.length >= 5 ? 'Many deployments: compare exit liquidity before choosing one chain; avoid unnecessary bridges' : p.chains.length >= 2 ? 'Several deployments: use a funded chain if possible; compare bridge cost before moving funds' : 'Single deployment: verify native funding and an exit route before any deposit';
		const trend = p.change_7d < -10 ? 'Sharp outflows: investigate withdrawals before entry' : p.change_7d > 10 ? 'Rapid inflows: check concentration; do not chase recent growth' : 'Stable-range snapshot: monitor liquidity, not just headline TVL';
		const size = p.tvl_usd > 1e9 ? 'Large pool: participation dilution can dominate rewards' : p.tvl_usd < 2e7 ? 'Small pool: limit exposure and test redemption first' : 'Mid-sized pool: stage deposits after checking depth';
		const age = !p.listed_at ? 'Unknown tracking date: category age is an estimate, not operating history' : p.tracking_years < .5 ? 'Short tracking history: require more evidence before scaling' : 'Longer tracking record: review recent changes rather than assuming safety';
		const focus = p.watch ? 'Watchlist inclusion is a research priority, not endorsement' : 'Beyond watchlist: independently verify relevance and access';
		const chains = p.chains.slice(0,3).join(', ') + (p.chains.length>3?' and other deployments':'');
		steps[0][0] += `; ${size}; ${age}; inspect ${p.category} dependencies across ${chains}`;
		if(p.family_token)steps[0][0]+='; name-family token reference exists; verify relationship';
		steps[1][0] += `; ${deployment}; confirm ${p.category} access on ${chain}; ${size}`;
		steps[2][0] += `; ${focus}; ${trend}; inspect the ${chain} spender for this ${p.category} workflow`;
		steps[3][0] += `; ${size}; chosen chain ${chain}; ${age}`;
		steps[4][0] += `; ${trend}; ${age}; compare ${p.category} liquidity across ${chains}`;
		steps[5][0] += `; ${deployment}; ${focus}; recheck ${p.category} redemption on ${chain}; ${trend}`;
		steps[6][0] += `; ${size}; ${trend}; check ${chain} settlement for ${p.category}`;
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
			farm_steps: steps.map(([s, c, m, n], i) => `${s.replace(/[.]+$/, '')}. Assumed fee $${c.toFixed(2)}, ${m} minutes, ${n} transactions.${i === 0 ? ` Capital $${capital}; modeled value $${p.implied_value_usd}.` : ''}`)
		};
	}
	function opportunities(rows) {
		return [1000, 5000, 25000].map(capital => {
			const counts = {FARM: 0, THIN: 0, SKIP: 0};
			let best;
			for (const p of rows) {
				const f = plan(p, capital);
				counts[f.verdict]++;
				if (!best || f.net > best.net) best = {name: p.name, net: f.net};
			}
			return {capital, counts, best};
		});
	}
	root.RadarFarm = {
		opportunities,
		plan,
		rates
	};
})(globalThis);
