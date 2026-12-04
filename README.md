# Token Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/hengzhiboy/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/hengzhiboy/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar is a web dashboard that answers one question: **which protocol that records no token yet is worth farming next, and what do I do about it?** It reads a sealed DefiLlama snapshot (758 protocols, 2026-11-14), ranks the pre-token ones by an implied launch value, and gives every ranked protocol a five-step farm plan with costs and times.

## The board

- **198 rows** — all 40 protocols on the snapshot's watchlist, plus every smaller pre-token protocol that is not a wrapped, staked or bridged product of a token that already trades. No arbitrary cutoff, no hardcoded names.
- **Implied value** — `TVL × category multiple × growth × maturity × breadth`, where the category multiple is the median market-cap/TVL of the live-token protocols in the same category *in this snapshot* (at least 3 comparables, otherwise the global median, clamped 0.08–1.20). Growth is the 7-day TVL change, maturity is how long the protocol has run with no token recorded, breadth is how many chains it is on. The full formula and every row's arithmetic are shown in the dashboard and in `lib/model.ts`.
- **Farm plans** — five concrete steps per protocol, built from its category, its chains and its size: what to do, what it costs, how long it takes. Steps never claim a points program or an airdrop exists.
- **Separated, not mixed** — protocols whose token already trades are listed apart as the live market (the model's comparables), never ranked.

“Records no token” means DefiLlama's record carries no token for the protocol — it is not proof the protocol has none. The implied value is this entry's own claim about what a launch would be worth if the protocol's record stayed as it is; it does not predict whether or when a token is issued.

## Run it

Node.js 22.18+ (the program is TypeScript run as-is, standard library only):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

That writes `out/board.json` (the ranked board), `out/data.js` (the dashboard's data), `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Then serve `out/` over HTTP and open `dashboard/` — the page renders with no network. In the grader the snapshot is at `/input/snapshot.json` and the output goes to `/output`.

## Layout

- `main.ts` — entrypoint: reads the snapshot, writes the board, data, dashboard, screenshots and dossier.
- `lib/model.ts` — the value model, the eligibility rule, and the farm-plan generator.
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`). Sortable columns, search, category / chain / TVL filters, a watchlist-only toggle, a detail view for every protocol (open it with `?protocol=<slug>` or `#<slug>`), and the live-token table.
- `screenshots/` — the board, a protocol detail view, and a filtered view.

## Screenshots

The three screenshots are real renders of this dashboard on the sealed snapshot: `1-board.jpg` (the board), `2-detail.jpg` (the #1 protocol's detail view), `3-filtered.jpg` (the board filtered to the RWA category).

---

<sub>Entered on [make.fun](https://make.fun/?ref=bgqv0m3v&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
