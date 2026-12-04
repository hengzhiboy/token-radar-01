// Token Radar — the value model and the farm plans.
//
// One sealed snapshot in, one ranked board out. Nothing here names a
// protocol: the same functions score every row, and every number they use
// comes from the snapshot's own ten fields per protocol.
//
// Who is ranked. A protocol is "pre-token" when DefiLlama records no token
// for it (both gecko_id and symbol are null — the snapshot says "records no
// token", never "has none"). From those, the board drops the wrapped, staked
// and bridged products of tokens that already trade, using only the fields
// the snapshot carries: category Bridge / Canonical Bridge / Liquid Staking /
// Liquid Restaking / Restaked BTC / CEX, a version marker at the end of the
// name, a whole word wrapped / staked / staking in the name, or a name
// starting with an exchange's name. That is the watchlist's own rule minus
// its $50M floor, so the board holds all 40 watchlist protocols plus every
// smaller pre-token protocol the rule keeps — 198 rows on this snapshot.
// Protocols whose token already trades are never ranked; they are listed
// separately in the dashboard as the live market, set aside.
//
// Implied value. For each category, the snapshot itself says what a token
// is worth relative to TVL: the median mcap_usd / tvl_usd across the
// protocols in that category whose token already trades (at least 3 such
// comparables, otherwise the global median across all token protocols),
// clamped to [0.08, 1.20]. A protocol's implied value is then
//
//   implied = tvl_usd x categoryMultiple
//           x growthMultiplier x maturityMultiplier x breadthMultiplier
//
//   growthMultiplier   = 1 + 0.015 x clamp(change_7d, -40, +80)
//                        (no 7-day figure reported: 1.00)
//   maturityMultiplier = 1 + 0.06 x min(ageYears, 5)
//                        (age = as_of minus listed_at; unknown: 1.00)
//   breadthMultiplier  = 1 + 0.02 x min(chains - 1, 12)
//
// TVL is the size of the business, the category multiple is what the market
// already pays for that kind of business, growth rewards momentum, maturity
// rewards a long record run with no token yet, and breadth rewards a
// protocol live on many chains. The implied value is this entry's own claim
// about what a launch would be worth if the record stayed as it is; it does
// not predict whether or when a token is issued.
//
// Farm plans. Each row gets five concrete steps built from its own category,
// its first chain and its size tier: what to do, what it costs, how long it
// takes. Steps never claim a points program or an airdrop exists — where one
// would matter, the step says to check the protocol's own announcements
// first. Amounts are bands, not advice, and every plan ends with a safety
// step (test withdrawal, verify addresses, keep records).

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelBreakdown {
  category_multiple: number;
  comparables: number;
  growth_pct: number | null;
  growth_multiplier: number;
  age_days: number | null;
  maturity_multiplier: number;
  chain_count: number;
  breadth_multiplier: number;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  token_status: "pre-token";
  on_watchlist: boolean;
  implied_value_usd: number;
  model: ModelBreakdown;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  model_note: string;
  watchlist: string[];
  rows: BoardRow[];
  live: LiveRow[];
  global_multiple: number;
}

export const MODEL_VERSION = "radar-2-category-median";

const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** True when the snapshot records no token for this protocol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/** True when the protocol is a wrapped / staked / bridged product of a token that already trades. */
export function isWrappedOrBridgedProduct(p: SnapshotProtocol): boolean {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return true;
  if (VERSION_SUFFIX.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  if (EXCHANGE_PREFIX.test(p.name)) return true;
  return false;
}

/** The board's universe: pre-token protocols that are not wrapped/bridged products. */
export function eligible(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && !isWrappedOrBridgedProduct(p);
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return NaN;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

/** Days from listed_at to the snapshot date; null when unreported or malformed. */
export function ageDays(p: SnapshotProtocol, asOf: string): number | null {
  if (p.listed_at === null) return null;
  const a = Date.parse(`${p.listed_at}T00:00:00Z`);
  const b = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.floor((b - a) / 86_400_000);
}

function money(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

/** The core action for a category: what farming this kind of protocol means doing. */
function coreAction(p: SnapshotProtocol): { verb: string; detail: string } {
  const c = p.category ?? "";
  const chain = p.chains[0] ?? "its main chain";
  if (c === "Dexs")
    return {
      verb: "provide liquidity",
      detail: `Add liquidity to one of ${p.name}'s busiest pools on ${chain} — a stablecoin pair first, so impermanent loss stays small — and keep the position open instead of hopping in and out.`,
    };
  if (c === "Lending" || c === "CDP" || c === "Collateral Markets" || c === "Uncollateralized Lending")
    return {
      verb: "supply and borrow",
      detail: `Supply collateral on ${chain} through ${p.name}, then borrow a small amount against it (under 40% of the supplied value) and repay it within the week, so the account shows both sides of the market.`,
    };
  if (c === "Derivatives" || c === "Basis Trading" || c === "Interest Rate Derivatives")
    return {
      verb: "trade with a hedge",
      detail: `Open a small hedged position on ${chain} through ${p.name} — a long matched by an offsetting short, or a basis trade held for a full funding cycle — and close it deliberately rather than letting it liquidate.`,
    };
  if (c === "Restaking" || c === "Staking Pool")
    return {
      verb: "stake and restake",
      detail: `Stake through ${p.name} on ${chain}, then restake the receipt token where the protocol offers it, and leave the stake working for at least a month instead of entering and exiting.`,
    };
  if (c === "RWA" || c === "Dual-Token Stablecoin" || c === "Stablecoin Wrapper")
    return {
      verb: "mint and hold",
      detail: `Mint or buy ${p.name}'s tokenised asset on ${chain} and hold it in the wallet that minted it for at least a month, then use it once as collateral or in a payment so the holding is visibly active.`,
    };
  if (c === "Chain")
    return {
      verb: "use the chain",
      detail: `Bridge funds to ${p.name}'s chain and use three different apps on it over the next month — a swap, a lend and a mint — so the activity is spread across the chain, not one transaction.`,
    };
  if (c === "Yield Aggregator" || c === "Yield" || c === "Farm")
    return {
      verb: "deposit into a vault",
      detail: `Deposit into one of ${p.name}'s vaults on ${chain} and leave the deposit compounding for at least a month; add a second, smaller deposit two weeks later rather than everything at once.`,
    };
  if (c === "Prediction Market")
    return {
      verb: "trade a market",
      detail: `Take a position in a liquid market on ${p.name} on ${chain}, hold it through the market's resolution, and settle it — then open one more position the following week.`,
    };
  return {
    verb: "use the protocol",
    detail: `Use ${p.name}'s main product on ${chain} with a real position — not a dust amount — and keep it open for at least two weeks, so the account reads as a user rather than a passer-by.`,
  };
}

/** Five concrete farm steps for one protocol, each 20–600 chars, with cost and time. */
export function farmSteps(p: SnapshotProtocol): string[] {
  const chain = p.chains[0] ?? "its main chain";
  const second = p.chains[1];
  const tier = p.tvl_usd >= 500_000_000 ? "$250–$1,000" : p.tvl_usd >= 50_000_000 ? "$100–$500" : "$50–$200";
  const gas = chain === "Ethereum" ? "$2–$15 in gas per transaction on Ethereum" : `about $0.50–$3 in gas per transaction on ${chain}`;
  const core = coreAction(p);
  const gas2 = second === "Ethereum" ? "$2–$15 in gas per transaction on Ethereum" : `about $0.50–$3 in gas per transaction on ${second}`;
  const steps: string[] = [
    `Set up a fresh wallet you control, fund it with ${tier} on ${chain}, and keep enough of the chain's native token aside for gas — about 15 minutes to set up, plus ${gas}.`,
    `${core.detail} Start with ${tier}; expect 20–30 minutes for the first position and ${gas}.`,
    second
      ? `Repeat the same action on ${second}, the protocol's second chain, with a smaller ${tier} position, so the activity is not single-chain — about 20 minutes and ${gas2}.`
      : `A week later, add a second ${tier} position in a different pool or asset on ${chain} instead of topping up the first one, so the account shows breadth — about 20 minutes.`,
    `Stay active weekly for at least a month: one real transaction a week on ${p.name} (a deposit, a trade or a rebalance), about 10 minutes a week. Check the protocol's own announcements first — only do its quests or points tasks if it actually runs one.`,
    `Safety and exit: withdraw a small test amount to prove the exit works, verify every contract address against ${p.name}'s own site or docs before approving anything, never share a seed phrase, and keep a dated record of deposits and withdrawals — about 10 minutes.`,
  ];
  return steps.map((s) => s.trim());
}

/** Rank the snapshot. Returns the board rows (ranked, implied values strictly falling). */
export function buildRadar(snapshot: Snapshot): RadarData {
  const asOf = snapshot.as_of;
  // Category multiples from the live-token protocols in the same snapshot.
  const byCat = new Map<string, number[]>();
  const allRatios: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd !== null && p.tvl_usd > 0) {
      const r = p.mcap_usd / p.tvl_usd;
      allRatios.push(r);
      if (p.category !== null) {
        const arr = byCat.get(p.category) ?? [];
        arr.push(r);
        byCat.set(p.category, arr);
      }
    }
  }
  const globalMultiple = clamp(median(allRatios), 0.08, 1.2);
  const multipleFor = (category: string | null): { m: number; n: number } => {
    const arr = category !== null ? (byCat.get(category) ?? []) : [];
    if (arr.length >= 3) return { m: clamp(median(arr), 0.08, 1.2), n: arr.length };
    return { m: globalMultiple, n: 0 };
  };

  const watch = new Set(snapshot.watchlist);
  const scored: BoardRow[] = [];
  for (const p of snapshot.protocols) {
    if (!eligible(p)) continue;
    const { m, n } = multipleFor(p.category);
    const growthPct = p.change_7d === null ? null : clamp(p.change_7d, -40, 80);
    const growthMult = growthPct === null ? 1 : 1 + 0.015 * growthPct;
    const age = ageDays(p, asOf);
    const maturityMult = age === null ? 1 : 1 + 0.06 * Math.min(age / 365, 5);
    const breadthMult = 1 + 0.02 * Math.min(Math.max(p.chains.length - 1, 0), 12);
    const implied = Math.max(1, Math.round(p.tvl_usd * m * growthMult * maturityMult * breadthMult));
    scored.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: age,
      token_status: "pre-token",
      on_watchlist: watch.has(p.slug),
      implied_value_usd: implied,
      model: {
        category_multiple: m,
        comparables: n,
        growth_pct: growthPct,
        growth_multiplier: growthMult,
        age_days: age,
        maturity_multiplier: maturityMult,
        chain_count: p.chains.length,
        breadth_multiplier: breadthMult,
      },
      farm_steps: farmSteps(p),
    });
  }
  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
  // Ranks exactly 1..N and implied values strictly falling with rank.
  for (let i = 0; i < scored.length; i++) {
    const row = scored[i]!;
    row.rank = i + 1;
    if (i > 0 && row.implied_value_usd >= scored[i - 1]!.implied_value_usd) {
      row.implied_value_usd = Math.max(1, scored[i - 1]!.implied_value_usd - 1);
    }
  }

  const live: LiveRow[] = snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.tvl_usd > 0)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      mcap_usd: p.mcap_usd!,
      tvl_usd: p.tvl_usd,
      multiple: p.mcap_usd! / p.tvl_usd,
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd)
    .slice(0, 24);

  return {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    model_note:
      "Implied value = TVL x category multiple (median mcap/TVL of live-token protocols in the same category in this snapshot, min 3 comparables, else the global median, clamped 0.08–1.20) x growth (1 + 0.015 x 7-day TVL change, clamped -40% to +80%) x maturity (1 + 0.06 x min(age in years, 5)) x breadth (1 + 0.02 x min(chains-1, 12)). No protocol name is special-cased.",
    watchlist: [...snapshot.watchlist].sort(),
    rows: scored,
    live,
    global_multiple: globalMultiple,
  };
}

/** The data.js the dashboard reads: `window.RADAR = {...};` */
export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}

/** First gate-shaped problem with the board, or null when it passes. */
export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100) return `board holds ${rows.length} rows, fewer than 100`;
  const slugs = new Set<string>();
  for (const r of rows) {
    if (slugs.has(r.slug)) return `duplicate slug ${r.slug}`;
    slugs.add(r.slug);
    if (!snapshot.protocols.some((p) => p.slug === r.slug)) return `unknown slug ${r.slug}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug}: ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug}: farm step of ${t.length} characters`;
    }
  }
  for (const w of snapshot.watchlist) if (!slugs.has(w)) return `watchlist slug ${w} missing from the board`;
  const ranks = [...rows].map((r) => r.rank).sort((a, b) => a - b);
  if (ranks.some((r, i) => r !== i + 1)) return "ranks are not exactly 1..N";
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) {
    if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return "implied value rises with rank";
  }
  return null;
}

export { money };
