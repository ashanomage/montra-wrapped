# Sample snapshots

Three real snapshots, one for each public demo wallet. They are exactly what the story and the film read, so the team can review the data shape without running the app.

| File | Persona | Wallet |
| --- | --- | --- |
| `sample-trader.json` | trader | `0x80bffee5c265061934b16fdfb1638d8d232061da` |
| `sample-launcher.json` | launcher | `0x2c21fd672225925fa9d12351de512b9415568d74` |
| `sample-holder.json` | holder | `0xc028a98477319006bd0eab0d436893310eab65cb` |

## What is inside

- `identity`: wallet, display address, chain, chain id, year, period, currency
- `persona`: trader, launcher or holder
- `moments`: debut, trading year, volume, favourite, biggest buy, top three, best winner, realized P/L, longest hold, and the closing line, each with a status
- `tokens`: token address, symbol, name and logo URL
- `quality`: source, number of swaps read, page count, coverage window and notes
- `brand`: site and X handle
- `id`: a short hash of the snapshot

## Privacy

These are public on-chain wallets that the live site already uses for the demo buttons. The files contain public trade, holding and launch data only. No private keys, no signatures and no personal data.

The app does not store user snapshots in this repository. It builds them in the browser and keeps a copy in `sessionStorage` for 10 minutes so repeat views are fast.

## Regenerate

Open the live site, pick a sample, then read the `mw:wrapped-1.0.0:<wallet>:<year>` key from `sessionStorage`. Or call `buildSnapshot(wallet, year)` from `web/src/snapshot.ts`.

Logos are URLs from Montra's public API. They are fetched and cached in memory when the page loads.
