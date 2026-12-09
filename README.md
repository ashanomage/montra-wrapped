# Montra Wrapped and Duel 2026

**Your year on Montra, wrapped. Or two wallets, eleven rounds, one winner.**

[Live site](https://montra-wrapped.pages.dev/) · [Source](https://github.com/ashanomage/montra-wrapped) · [montramarkets.xyz](https://montramarkets.xyz) · [@MontraXYZ](https://x.com/MontraXYZ)

![Montra Wrapped share card](docs/screens/07-share-card.jpg)

## What it is

Montra Wrapped turns a public wallet's year on Montra into a short, cinematic recap. Paste an address and the site plays a nine part story: your debut, your trading year, the token you kept coming back to, your biggest buy, your top trades, your best winner, your longest hold, and the year in one line.

At the end, the story becomes a 30 second film. You can save it as a 9:16 or 16:9 MP4, save a 1600x900 card for X, or post a pre-written recap.

**Montra Duel** is the second mode. Pick two public wallets and it plays an eleven round fight: volume, trades, whale buys, win rate, best trade, diamond hands, builder, P/L, bag size, paid by the house, and OG. Every round compares one real number from both wallets' snapshots and stamps the winner. The verdict becomes a 30 second fight film and a 1600x900 scoreboard card, with a share link that opens the same matchup ready to run.

There is no wallet connection and no signature. The site only reads public data.

<p align="center"><img src="docs/screens/preview.gif" width="260" alt="Montra Wrapped motion preview"></p>

<p align="center"><a href="https://github.com/ashanomage/montra-wrapped/releases/download/v1.1.0/montra-wrapped-sample-9x16.mp4">Watch the sample film, 9:16, 30 seconds, MP4</a></p>

## The experience

| Wrapped landing | The story | The recap |
| --- | --- | --- |
| ![Landing page](docs/screens/01-landing.jpg) | ![Trading year](docs/screens/03-trading-year.jpg) | ![Recap screen](docs/screens/06-recap.jpg) |

| A moment | A moment | The card |
| --- | --- | --- |
| ![Favorite token](docs/screens/04-favorite-token.jpg) | ![Biggest winner](docs/screens/05-biggest-winner.jpg) | ![Share card](docs/screens/07-share-card.jpg) |

## The Duel

| Setup | A round | The verdict |
| --- | --- | --- |
| ![Duel setup](docs/screens/08-duel-landing.jpg) | ![Duel round](docs/screens/09-duel-round.jpg) | ![Duel result](docs/screens/10-duel-result.jpg) |

![Duel win card](docs/screens/11-duel-card.jpg)

<p align="center"><a href="https://github.com/ashanomage/montra-wrapped/releases/download/v1.1.0/montra-duel-sample-9x16.mp4">Watch the sample duel film, 9:16, 30 seconds, MP4</a></p>

## How it works

1. **Paste a public wallet.** The site validates the address and fetches the wallet's year from Montra's public indexer: swaps, holdings, launches, lanes and earned rewards, plus token metadata for every token involved.
2. **Build a snapshot.** Trades are normalised, buys and sells are separated, volume is summed in USD at execution, realized P/L is matched against average cost, and the longest hold is measured. The snapshot is the only thing the visuals read.
3. **Play the story.** A canvas renderer draws each moment as a scene: counters, ticket stubs, dot grids, sealed logos and the valley plate. The viewer taps or uses the arrow keys. The layout adapts to 16:9 on desktop and 9:16 on a phone.
4. **Make the film.** The same scene code is redrawn frame by frame at 30 fps, encoded with the device's hardware encoder through WebCodecs and muxed with the soundtrack by MediaBunny. Encoding runs in a Web Worker so the tab stays responsive.
5. **Share it.** The film downloads as MP4, the card downloads as PNG, and the post text is pre-filled for X with the wallet's highlights and a recap link.

### Duel

1. **Pick two wallets.** The app builds the same snapshot for each one, in parallel, from the same public API.
2. **Play eleven rounds.** Each round compares one number from both snapshots: volume, trades, whale buys, win rate, best trade, diamond hands, builder, P/L, bag size, paid by the house, and OG. A missing value cannot win, and an exact tie is a draw.
3. **Crown the verdict.** The wallet that takes more rounds wins. The result becomes a story, a 30 second fight film and a 1600x900 scoreboard card.
4. **Share the matchup.** The duel link opens `?duel=walletA,walletB`, so the same fight can be replayed by anyone.

Everything runs in the browser. There is no server, no database and no API key.

### Data sources

Read only, from `https://api.montramarkets.xyz`:

| Endpoint | Used for |
| --- | --- |
| `/api/config` | chain and protocol metadata |
| `/api/wallets/{wallet}/swaps` | trades, volume, buys and sells, realized P/L |
| `/api/wallets/{wallet}/holdings` | current bag and longest hold |
| `/api/wallets/{wallet}/launches` | launcher persona and launches |
| `/api/wallets/{wallet}/lanes` | lane activity |
| `/api/wallets/{wallet}/earned` | rewards |
| `/api/tokens/{token}` | name, symbol and logo |

Values are USD at execution time. Trades without a price are counted but not valued, and the UI says so. Rankings are deliberately omitted because the public API does not expose a verified cohort.

Duel reads the same endpoints for both wallets, so a duel is the same six reads per wallet, plus token metadata. No new data source is involved.

## Stack

- React 19 and TypeScript
- esbuild for the static build
- Canvas 2D for the story and the film frames
- MediaBunny and WebCodecs for in-browser MP4 encoding
- Plain CSS, Instrument Serif, Inter and JetBrains Mono (SIL OFL)

## Run it locally

```bash
npm install
npm run build     # static output in web/dist
npm run dev       # dev server on http://localhost:5181
```

Any static host works. Deploy the contents of `web/dist`.

## Tested

- The three sample wallets: trader, launcher and holder.
- Story playback on desktop Chrome.
- Card export. The card in this README is a real export.
- A 9:16 film export, attached to the release.
- A full duel run with the trader vs launcher sample, including the verdict, scoreboard card and share link.
- The layout adapts to a 9:16 story on phones.
- No render server is used. The export runs on the visitor's device, so there is no per-wallet compute cost.

## Project structure

```
web/
  index.html          page shell and social meta
  build.mjs           esbuild config, copies the static assets
  src/
    main.tsx          routing between landing, story, film, recap and duel
    duel.ts           the eleven rounds, verdict, duel scenes and win card
    snapshot.ts       wallet data to snapshot
    scenes.ts         the nine moments, layout and timelines
    draw.ts           shared canvas helpers and assets
    player.ts         live story playback
    exporter.ts       film export front
    encode.ts         frame by frame encode and mux
    audio.ts          score and sound cues
    card.ts           the 1600x900 share card
    takeover.ts       the transition into full screen
    style.css         the interface
  assets/             fonts, logos, artwork, score and sound effects
  assets/samples/     three public demo snapshots, see docs/DATA.md
docs/screens/         screenshots and the motion preview
docs/DATA.md          data, snapshots and privacy
```

## Data and privacy

**No user data is sent to a server or committed to the repository. The site builds a snapshot in the browser, caches it for 10 minutes, and keeps nothing else.**

The site is a static build. At runtime the browser reads Montra's public indexer, builds the snapshot, draws the story, and downloads the film or card to the visitor's device. There is no server, no database, no object storage and no API key.

- No wallet connection, no signature, no transaction.
- No analytics, no accounts, no cookies.
- The built snapshot is cached in `sessionStorage` for 10 minutes so repeat views are fast, then it expires. A duel caches two snapshots the same way.
- No user wallet data is committed to the repository.
- The address is kept in the URL so a recap link can be shared. A duel keeps both addresses in `?duel=`.
- Nothing is written to the Montra API. All requests are reads.

Three snapshots for the public demo wallets are included in [`web/assets/samples`](web/assets/samples) so the team can review the exact data shape: identity, persona, moments, tokens and quality. They contain public on-chain data only, no private keys and no personal data.

Read the full data note in [docs/DATA.md](docs/DATA.md), including a short answer you can send to the Montra team.

The site is not financial advice. Montra branding, artwork, token logos and the score belong to Montra and are used here to portray Montra. The source code is released under the MIT licence; the brand assets are not.

## Credits

<img src="docs/author.jpg" width="56" height="56" alt="@ash_anomage">

Built by [@ash_anomage](https://x.com/ash_anomage) for Montra.

Montra Wrapped is an independent community project and is not an official Montra product unless Montra says so.
