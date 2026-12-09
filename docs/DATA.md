# Data, snapshots and privacy

Montra Wrapped has no server and no database. It builds a snapshot in the visitor's browser, keeps a copy for 10 minutes so repeat views are fast, and never sends that snapshot anywhere. The repository contains three public demo snapshots as examples, and no user data.

## Where data lives

| Place | What |
| --- | --- |
| Montra API | Public, read-only source data. The app only makes GET requests. |
| Browser memory and `sessionStorage` | The built snapshot, kept for 10 minutes per wallet and year. Cleared when the session ends. |
| This repository | Three snapshots for the public demo wallets, used as examples. No user data. |
| Server, database, object storage | None. The app has no backend. |

## What is not stored

- No account, no login, no cookie.
- No analytics or tracking.
- No user wallet snapshot in the repository, in a database or on a server.
- No API key, because the Montra API is public and key-less.
- No transaction, no signature and no wallet connection.

## Sample snapshots in this repository

The folder [`web/assets/samples`](../web/assets/samples) contains three real snapshots, one for each demo wallet:

| File | Persona |
| --- | --- |
| `sample-trader.json` | trader |
| `sample-launcher.json` | launcher |
| `sample-holder.json` | holder |

These are public on-chain wallets that the live site already uses for the `a trader`, `a launcher` and `a holder` buttons. The files show the exact shape the story and the film read: identity, persona, moments, tokens, quality, brand and id. They contain no private keys, no signatures and no personal data.

## The browser cache

`web/src/snapshot.ts` stores the finished snapshot under `mw:wrapped-1.0.0:<wallet>:<year>` in `sessionStorage` with a timestamp. A repeat view within 10 minutes reuses it, which is why a second open is instant. It is a cache, not a record:

- It stays in the visitor's browser.
- It expires after 10 minutes.
- It disappears when the session ends.
- It is never uploaded or shared.

Logos are fetched from Montra's public API as images and kept in memory for the page. They are not written to storage.

## Duel

A duel builds two snapshots, one for each wallet, with the same builder and the same cache key. Both live in `sessionStorage` for 10 minutes and expire the same way. The eleven round verdict is computed in memory from those two snapshots.

The duel link keeps both addresses in `?duel=walletA,walletB` so the matchup can be shared and replayed. Nothing else is stored.

## What the site reads

At runtime the browser calls Montra's public indexer over HTTPS. All requests are reads.

| Endpoint | Read |
| --- | --- |
| `/api/config` | chain and protocol metadata |
| `/api/wallets/{wallet}/swaps` | the wallet's trades for the year |
| `/api/wallets/{wallet}/holdings` | current holdings |
| `/api/wallets/{wallet}/launches` | launches by the wallet |
| `/api/wallets/{wallet}/lanes` | lane activity |
| `/api/wallets/{wallet}/earned` | rewards |
| `/api/tokens/{token}` | token name, symbol and logo |

No write endpoints are called. No key is sent.

## Data flow

```
browser
  -> api.montramarkets.xyz (read only)
  -> snapshot in memory, cached in sessionStorage for 10 minutes
  -> canvas story and 30 second film
  -> MP4 or PNG downloaded by the visitor
```

## Share links

A recap link keeps the wallet address in the URL so a person can share their own recap. That address is only used for the public API reads above. Nothing is saved on a server.

## If Montra asks where the data is stored

> Montra Wrapped does not store user data on a server. It is a static site that reads Montra's public indexer in the visitor's browser and keeps the built snapshot in `sessionStorage` for 10 minutes so repeat views are fast. There is no database, no backend and no API key. The repository includes three snapshots for the public demo wallets as examples, and no user data.
