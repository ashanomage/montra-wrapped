# Montra Wrapped 2026

**Your year on Montra, as a 30-second film you can save and post.**

[![Live site](https://img.shields.io/badge/live-montra--wrapped.pages.dev-d4b46a?style=flat-square)](https://montra-wrapped.pages.dev/)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2b2b2b?style=flat-square)](LICENSE)

[Live site](https://montra-wrapped.pages.dev/) · [montramarkets.xyz](https://montramarkets.xyz) · [@MontraXYZ](https://x.com/MontraXYZ)

![Montra Wrapped share card](docs/screens/07-share-card.jpg)

## What it is

Montra Wrapped turns a public wallet's year on Montra into a short, cinematic recap. Paste an address and the site plays a nine part story: your debut, your trading year, the token you kept coming back to, your biggest buy, your top trades, your best winner, your longest hold, and the year in one line.

At the end, the story becomes a 30 second film. You can save it as a 9:16 or 16:9 MP4, save a 1600x900 card for X, or post a pre-written recap.

There is no wallet connection and no signature. The site only reads public data.

## The experience

| Landing | The story | The recap |
| --- | --- | --- |
| ![Landing page](docs/screens/01-landing.jpg) | ![Trading year](docs/screens/03-trading-year.jpg) | ![Recap screen](docs/screens/06-recap.jpg) |

| A moment | A moment | The card |
| --- | --- | --- |
| ![Favorite token](docs/screens/04-favorite-token.jpg) | ![Biggest winner](docs/screens/05-biggest-winner.jpg) | ![Share card](docs/screens/07-share-card.jpg) |

## How it works

1. **Paste a public wallet.** The site validates the address and fetches the wallet's year from Montra's public indexer: swaps, holdings, launches, lanes and earned rewards, plus token metadata for every token involved.
2. **Build a snapshot.** Trades are normalised, buys and sells are separated, volume is summed in USD at execution, realized P/L is matched against average cost, and the longest hold is measured. The snapshot is the only thing the visuals read.
3. **Play the story.** A canvas renderer draws each moment as a scene: counters, ticket stubs, dot grids, sealed logos and the valley plate. The viewer taps or uses the arrow keys. The layout adapts to 16:9 on desktop and 9:16 on a phone.
4. **Make the film.** The same scene code is redrawn frame by frame at 30 fps, encoded with the device's hardware encoder through WebCodecs and muxed with the soundtrack by MediaBunny. Encoding runs in a Web Worker so the tab stays responsive.
5. **Share it.** The film downloads as MP4, the card downloads as PNG, and the post text is pre-filled for X with the wallet's highlights and a recap link.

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

## Project structure

```
web/
  index.html          page shell and social meta
  build.mjs           esbuild config, copies the static assets
  src/
    main.tsx          routing between landing, story, film and recap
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
docs/screens/         screenshots used in this README
```

## Privacy

- No wallet connection, no signature, no transaction.
- No analytics, no accounts, no storage of wallet addresses.
- The address is kept in the URL so a recap link can be shared.
- Nothing is written to the Montra API. All requests are reads.

The site is not financial advice. Montra branding, artwork, token logos and the score belong to Montra and are used here to portray Montra. The source code is released under the MIT licence; the brand assets are not.

## Credits

<img src="docs/author.jpg" width="56" height="56" alt="@ash_anomage">

Built by [@ash_anomage](https://x.com/ash_anomage) for Montra.

Montra Wrapped is an independent community project and is not an official Montra product unless Montra says so.
