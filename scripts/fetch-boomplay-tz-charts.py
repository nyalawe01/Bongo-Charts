#!/usr/bin/env python3
"""
Playwright scraper for Boomplay Tanzania (TZ) official charts:
  - Weekly Top 100 Tanzania: https://www.boomplay.com/playlists/EQGL0iRik5-RrlgWhI3fTyXa
  - Daily 100 Tanzania:      https://www.boomplay.com/playlists/EQFXchHBskjNVk24oAs_B7Tl
Outputs JSON to stdout matching BoomplayRapidApi result shape:
  { weeklySongs, dailySongs, weeklyArtists, weeklyAlbums, errors }
"""
import json
import re
import sys
from playwright.sync_api import sync_playwright

WEEKLY_URL = "https://www.boomplay.com/playlists/EQGL0iRik5-RrlgWhI3fTyXa"
DAILY_URL = "https://www.boomplay.com/playlists/EQFXchHBskjNVk24oAs_B7Tl"


def parse_tracks_from_dom(page):
    return page.evaluate(
        """() => {
          const rows = [];
          const seen = new Set();
          const items = document.querySelectorAll(
            'ol.noneSelect li, .musicList li, .songList li, tr[data-id], li[data-id], [class*="songItem"], [class*="trackItem"]'
          );
          let rank = 0;
          for (const el of items) {
            const titleEl = el.querySelector(
              'a.songName, .songName, a[href*="/songs/"], [class*="songName"], [class*="title"]'
            );
            const artistEl = el.querySelector(
              'a.artistName, .artistName, a[href*="/artists/"], [class*="artistName"], [class*="singer"]'
            );
            const title = (titleEl?.textContent || '').trim();
            const artist = (artistEl?.textContent || '').trim();
            if (!title || title.length > 160) continue;
            const href = titleEl?.getAttribute('href') || '';
            const idMatch = href.match(/\/songs\/(\d+)/);
            const id = el.getAttribute('data-id') || (idMatch ? idMatch[1] : '');
            const key = (id || title.toLowerCase()) + '::' + artist.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            rank += 1;
            const imgEl = el.querySelector('img');
            const artworkUrl =
              imgEl?.getAttribute('data-src') ||
              imgEl?.getAttribute('src') ||
              null;
            rows.push({
              id: id || String(rank),
              title,
              artist: artist || 'Unknown Artist',
              artworkUrl: artworkUrl && artworkUrl.startsWith('http') ? artworkUrl : null,
              rank,
              rankChange: null,
              playCount: null,
              favoriteCount: null,
              albumName: null,
            });
            if (rows.length >= 100) break;
          }
          return rows;
        }"""
    )


def scrape_playlist(page, url, errors):
    captured_songs = []

    def on_response(resp):
        try:
            ct = resp.headers.get("content-type", "")
            if "json" not in ct.lower():
                return
            if not any(k in resp.url.lower() for k in ("playlist", "music", "song", "chart", "col")):
                return
            data = resp.json()
            candidates = []
            if isinstance(data, dict):
                for k in ("data", "result", "list", "musicList", "songs", "tracks"):
                    v = data.get(k)
                    if isinstance(v, list) and len(v) >= 5:
                        candidates = v
                        break
                    if isinstance(v, dict):
                        for k2 in ("list", "musicList", "songs", "tracks", "items"):
                            v2 = v.get(k2)
                            if isinstance(v2, list) and len(v2) >= 5:
                                candidates = v2
                                break
            if candidates and len(candidates) > len(captured_songs):
                parsed = []
                for idx, item in enumerate(candidates[:100]):
                    if not isinstance(item, dict):
                        continue
                    title = str(item.get("title") or item.get("itemName") or item.get("name") or "").strip()
                    artist = str(
                        item.get("artist")
                        or item.get("singerName")
                        or item.get("artistName")
                        or (item.get("artists", [{}])[0].get("name") if isinstance(item.get("artists"), list) and item.get("artists") else "")
                        or ""
                    ).strip()
                    if not title:
                        continue
                    art = item.get("cover") or item.get("img") or item.get("artworkUrl") or item.get("picUrl")
                    if isinstance(art, dict):
                        art = art.get("url") or art.get("large") or art.get("medium")
                    pc = item.get("playCount") or item.get("plays") or item.get("listenCount")
                    try:
                        pc = int(pc) if pc is not None else None
                    except Exception:
                        pc = None
                    parsed.append(
                        {
                            "id": str(item.get("itemId") or item.get("id") or item.get("musicId") or idx + 1),
                            "title": title,
                            "artist": artist or "Unknown Artist",
                            "artworkUrl": str(art) if isinstance(art, str) and art.startswith("http") else None,
                            "rank": idx + 1,
                            "rankChange": None,
                            "playCount": pc,
                            "favoriteCount": None,
                            "albumName": str(item.get("albumName") or "") or None,
                        }
                    )
                if len(parsed) > len(captured_songs):
                    captured_songs.clear()
                    captured_songs.extend(parsed)
        except Exception:
            pass

    page.on("response", on_response)
    try:
        page.goto(url, wait_until="domcontentloaded", timeout=35000)
        page.wait_for_timeout(5000)
        for _ in range(3):
            page.mouse.wheel(0, 1400)
            page.wait_for_timeout(900)
        dom_songs = parse_tracks_from_dom(page)
        if len(captured_songs) >= len(dom_songs) and len(captured_songs) > 0:
            return captured_songs
        return dom_songs
    except Exception as e:
        errors.append(f"Playwright scrape failed for {url}: {e}")
        return captured_songs
    finally:
        page.remove_listener("response", on_response)


def derive_artists(songs):
    scores = {}
    for s in songs:
        raw_artist = s.get("artist") or ""
        primary = re.split(r"\s*(?:ft\.?|feat\.?|featuring|&|,|x)\s*", raw_artist, flags=re.I)[0].strip()
        if not primary or primary.lower() == "unknown artist":
            continue
        key = primary.lower()
        pts = max(1, 101 - int(s.get("rank") or 100))
        if key not in scores:
            scores[key] = {"name": primary, "pts": 0, "art": s.get("artworkUrl")}
        scores[key]["pts"] += pts
    ranked = sorted(scores.values(), key=lambda x: x["pts"], reverse=True)[:50]
    return [
        {
            "id": re.sub(r"[^a-z0-9]+", "_", a["name"].lower()).strip("_") or str(i + 1),
            "name": a["name"],
            "avatarUrl": a["art"],
            "rank": i + 1,
            "playCount": None,
            "followerCount": None,
        }
        for i, a in enumerate(ranked)
    ]


def main():
    errors = []
    weekly_songs = []
    daily_songs = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            locale="en-TZ",
            viewport={"width": 1280, "height": 900},
        )
        page = context.new_page()
        weekly_songs = scrape_playlist(page, WEEKLY_URL, errors)
        daily_songs = scrape_playlist(page, DAILY_URL, errors)
        browser.close()

    weekly_artists = derive_artists(weekly_songs or daily_songs)
    print(
        json.dumps(
            {
                "weeklySongs": weekly_songs,
                "dailySongs": daily_songs,
                "weeklyArtists": weekly_artists,
                "weeklyAlbums": [],
                "errors": errors,
            }
        )
    )


if __name__ == "__main__":
    main()
