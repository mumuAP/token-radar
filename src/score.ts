/** Input contracts mirror the sealed snapshot, without adding live data. */
export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  listed_at: string | null;
  symbol: string | null;
  gecko_id: string | null;
}

export interface Snapshot {
  as_of: string;
  protocols: Protocol[];
  watchlist: string[];
}

/** Reject corrupt input rather than serializing NaN as a plausible null. */
export function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite`);
  return value;
}

export function clamp(value: number, low: number, high: number): number {
  finite(value, 'clamp value');
  return Math.max(low, Math.min(high, value));
}

/** Upper median deliberately preserves the original even-sample convention. */
export function median(values: number[]): number {
  values.forEach(value => finite(value, 'peer ratio'));
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0.4;
}

export function peerRatio(protocol: Protocol): number {
  if (!(protocol.tvl_usd > 0) || !(protocol.mcap_usd! > 0)) {
    throw new Error(`${protocol.slug}: peer requires positive TVL and market cap`);
  }
  return clamp(protocol.mcap_usd! / protocol.tvl_usd, 0.05, 3);
}

export function growthFactor(change: number | null): number {
  return 1 + clamp(change ?? 0, -50, 50) / 200;
}

export function trackingDays(asOf: string, listedAt: string | null): number | null {
  const end = finite(Date.parse(asOf), 'snapshot date');
  if (listedAt === null) return null;
  const start = finite(Date.parse(listedAt), 'listing date');
  return Math.max(0, (end - start) / 86400000);
}

/** Tracking history is a maturity proxy, never time spent without a token. */
export function maturityFactor(days: number | null): number {
  if (days === null) return 0.85;
  if (finite(days, 'tracking days') < 0) throw new Error('tracking days must be nonnegative');
  return 0.8 + 0.2 * Math.min(days / 730, 1);
}

export function validateSnapshot(snapshot: Snapshot): void {
  finite(Date.parse(snapshot.as_of), 'snapshot date');
  if (!Array.isArray(snapshot.protocols)) throw new Error('protocols must be an array');
  if (!Array.isArray(snapshot.watchlist)) throw new Error('watchlist must be an array');
  const slugs = new Set<string>();
  for (const protocol of snapshot.protocols) {
    if (!protocol.slug || /\s/.test(protocol.slug)) throw new Error('invalid protocol slug');
    if (slugs.has(protocol.slug)) throw new Error(`duplicate slug: ${protocol.slug}`);
    slugs.add(protocol.slug);
    if (!protocol.name?.trim()) throw new Error(`${protocol.slug}: missing name`);
    if (!Array.isArray(protocol.chains)) throw new Error(`${protocol.slug}: missing chains`);
    if (finite(protocol.tvl_usd, 'TVL') < 0) throw new Error(`${protocol.slug}: negative TVL`);
    if (protocol.mcap_usd !== null) finite(protocol.mcap_usd, 'market cap');
    if (protocol.change_7d !== null) finite(protocol.change_7d, 'growth');
    trackingDays(snapshot.as_of, protocol.listed_at);
  }
  for (const slug of snapshot.watchlist) {
    if (!slugs.has(slug)) throw new Error(`unknown watchlist slug: ${slug}`);
  }
}

export function makeContext(snapshot: Snapshot) {
  validateSnapshot(snapshot);
  const peers = snapshot.protocols.filter(p => p.mcap_usd! > 0 && p.tvl_usd > 0);
  const global = median(peers.map(peerRatio));
  return { peers, global, asOf: snapshot.as_of, watchlist: snapshot.watchlist };
}

/** Hard evidence always wins over watchlist membership, including a zero cap. */
export function eligibility(protocol: Protocol, watchlist: string[] = []) {
  const recorded = [protocol.symbol, protocol.gecko_id, protocol.mcap_usd]
    .some(value => value !== null && value !== undefined && value !== '');
  if (recorded) return { candidate: false, recorded, reason: 'Token field recorded' };
  const category = protocol.category ?? '';
  if (['CEX', 'Bridge', 'Canonical Bridge', 'Cross Chain Bridge'].includes(category)) {
    return { candidate: false, recorded, reason: 'Exchange or bridge reference' };
  }
  if (protocol.slug.toLowerCase() === 'wbtc') {
    return { candidate: false, recorded, reason: 'Wrapped asset reference' };
  }
  // The sealed list resolves protocol-vs-product ambiguity, not hard evidence.
  if (watchlist.includes(protocol.slug)) {
    return { candidate: true, recorded, reason: 'Official watchlist protocol' };
  }
  const assetCategory = ['Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'Stablecoin Wrapper', 'Staking Pool'];
  const assetName = /\b(wrapped|staked|staking)\b/i.test(protocol.name);
  const exchangeName = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i.test(protocol.name);
  if (assetCategory.includes(category) || assetName || exchangeName) {
    return { candidate: false, recorded, reason: 'Wrapped or staking product reference' };
  }
  if (/\s+v?\d+(\.\d+)?$/i.test(protocol.name)) {
    return { candidate: false, recorded, reason: 'Versioned product reference' };
  }
  return { candidate: true, recorded, reason: 'Extended candidate; no token recorded' };
}

/** Keep multiplication order stable: floating-point reassociation changes rounding. */
export function scoreProtocol(protocol: Protocol, context: ReturnType<typeof makeContext>) {
  const group = context.peers.filter(peer => peer.category === protocol.category);
  const base = group.length >= 5 ? median(group.map(peerRatio)) : context.global;
  const days = trackingDays(context.asOf, protocol.listed_at);
  const growth = growthFactor(protocol.change_7d);
  const maturity = maturityFactor(days);
  const status = eligibility(protocol, context.watchlist);
  const value = status.candidate ? Math.max(1, Math.round(protocol.tvl_usd * base * growth * maturity)) : 1;
  if (!Number.isSafeInteger(value) || value > 100000000000000) {
    throw new Error(`${protocol.slug}: implied value exceeds board limits`);
  }
  return { base, days, growth, maturity, value, peer_count: group.length, ...status };
}
