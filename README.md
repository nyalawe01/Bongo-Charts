# Bongo Charts

**Bongo Charts** is a Billboard-style multi-DSP music chart platform for Tanzania — tracking **Tanzanian Songs, Albums, and Artists** across **Apple Music Tanzania, YouTube Tanzania, Shazam Tanzania, and Spotify**, with a human-in-the-loop **Curator & Match Approval Studio** for accurate cross-DSP entity resolution.

## Core Features

- **Combined Multi-DSP Weekly Charts (Friday–Thursday Tracking Week)**
  - **Bongo Hot 100** (`overall_songs`) — Composite song chart blending Apple Music TZ, YouTube TZ, Shazam TZ, and Spotify metrics.
  - **Bongo Albums 100** (`overall_albums`) — Top albums & EPs in Tanzania.
  - **Bongo Artist 100** (`overall_artists`) — Artist power ranking rolling up lead & featured song credits, album performance, and Spotify popularity.
- **Individual DSP Charts**
  - Apple Music Tanzania Top 100 Songs & Top 100 Albums
  - Shazam Tanzania Top 100 Songs
  - YouTube Tanzania Top Music & Trending
  - Spotify Tanzania Catalog Popularity
- **Dual Eligibility Scope Toggle**
  - Switch instantaneously between **Tanzanian Artists (Lead or Featured)** and **All Releases Charting in Tanzania**.
- **Curator & Match Approval Studio (`/admin`)**
  - Seed canonical artist metadata via **Spotify Artist URLs/IDs** and manually attach official **YouTube channels / `@handles`**.
  - Review incoming DSP chart strings (`Pending` → `Approve`, `Remap`, or `Reject`) so Official Videos, Lyric Videos, Shazam entries, and Apple Music tracks lock permanently onto one canonical song or album.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` and click **Sync Live DSPs** in the top navigation bar to populate the SQLite database (`data/charts.sqlite`) with live Tanzania chart data.

## Scheduled Background Syncs

Run a multi-DSP sync from cron (recommended every **6 hours**):

```bash
npm run sync:tz
```

Example crontab:

```cron
0 */6 * * * cd /path/to/bongo-charts && npm run sync:tz
```

## Optional API Credentials

Copy `.env.example` to `.env.local` and provide:

- `SPOTIFY_CLIENT_ID` & `SPOTIFY_CLIENT_SECRET` — Enables full Spotify Web API catalog, ISRC, follower, and popularity ingestion for registered Tanzanian artists (without keys, Spotify URLs still resolve via Spotify's public oEmbed endpoint).
- `YOUTUBE_API_KEY` — Enables direct YouTube Data API v3 `regionCode=TZ` Music chart polling and channel view-count snapshots alongside Kworb YouTube Trending.
