# Data, snapshots and privacy

Montra Wrapped does not store wallet data. The site is static, and every snapshot is built in the visitor's browser for the length of the visit.

## What is stored

Nothing.

- No database, no object storage, no server.
- No analytics, no accounts, no cookies.
- No wallet address, trade or snapshot is written to disk by the app.
- No snapshot is committed to this repository.
- No API key is needed or included.

## What is in this repository

The repository contains the site source, fonts, artwork, audio, token logos, screenshots and documentation. That is all.

The only wallet addresses in the code are three public sample wallets in `web/src/main.tsx`, used by the `a trader`, `a launcher` and `a holder` demo buttons. They are the same samples the live site already shows. They are public addresses, not private keys, and they can be removed or replaced in one edit.

There are no `.env` files, no credentials, no database dumps and no saved snapshots in the repository.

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

No write endpoints are called. No key is sent, because the API is public and read only.

## The snapshot

`web/src/snapshot.ts` builds an in-memory snapshot from those responses. It holds the wallet address, chain, year, token metadata, the moments used by the story, and a quality note. It exists only inside the page.

From there the snapshot feeds the canvas story and the film exporter. The finished MP4 or PNG is downloaded to the visitor's device. Neither the snapshot nor the export is uploaded.

## Data flow

```
browser
  -> api.montramarkets.xyz (read only)
  -> snapshot in memory
  -> canvas story and 30 second film
  -> MP4 or PNG downloaded by the visitor
```

## Share links

A recap link keeps the wallet address in the URL so a person can share their own recap. That address is only used for the public API reads above. Nothing is saved on a server.

## If Montra asks where the data is stored

> Montra Wrapped does not store wallet data. It is a static site that reads Montra's public indexer in the visitor's browser. There is no server, no database and no API key. The only wallet addresses in the repository are three public sample wallets used by the demo buttons, and they can be removed on request.
