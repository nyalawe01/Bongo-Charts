#!/usr/bin/env python3
"""
Fetches the 3 official public Spotify Tanzania charts directly via headless Chromium
by intercepting Spotify's Pathfinder GraphQL countryHubContent responses:
  - https://open.spotify.com/popular-all/trending-songs/tz  (TRENDING_SONGS)
  - https://open.spotify.com/popular-all/popular-artists/tz (POPULAR_ARTISTS)
  - https://open.spotify.com/popular-all/popular-albums/tz  (POPULAR_ALBUMS)

Outputs a single JSON object to stdout. No login or API key required.
"""

from datetime import datetime, timezone
import json
import sys
from playwright.sync_api import sync_playwright


TARGETS = [
    ("trending-songs/tz", "TRENDING_SONGS", "songs"),
    ("popular-artists/tz", "POPULAR_ARTISTS", "artists"),
    ("popular-albums/tz", "POPULAR_ALBUMS", "albums"),
]


def extract_id(uri: str) -> str:
    if not uri:
        return ""
    return uri.split(":")[-1].strip()


def best_image(sources) -> str | None:
    if not isinstance(sources, list) or not sources:
        return None
    ranked = sorted(
        (s for s in sources if isinstance(s, dict) and s.get("url")),
        key=lambda s: int(s.get("width") or s.get("height") or 0),
        reverse=True,
    )
    return ranked[0]["url"] if ranked else None


def parse_items(content_id: str, payload: dict) -> list[dict]:
    items = (
        payload.get("data", {})
        .get("countryHubContent", {})
        .get("items", {})
        .get("items", [])
    )
    parsed: list[dict] = []
    for idx, entry in enumerate(items, start=1):
        data = entry.get("data") or {}
        uri = entry.get("_uri") or data.get("uri") or ""
        item_id = extract_id(uri)
        if not item_id:
            continue

        if content_id == "TRENDING_SONGS":
            title = (data.get("name") or "").strip()
            artist_items = (data.get("artists") or {}).get("items") or []
            artists = [
                {
                    "id": extract_id(a.get("uri") or ""),
                    "name": ((a.get("profile") or {}).get("name") or "").strip(),
                }
                for a in artist_items
                if ((a.get("profile") or {}).get("name") or "").strip()
            ]
            art = best_image(
                ((data.get("albumOfTrack") or {}).get("coverArt") or {}).get("sources")
            )
            if not title or not artists:
                continue
            parsed.append(
                {
                    "rank": idx,
                    "id": item_id,
                    "title": title,
                    "artists": artists,
                    "artworkUrl": art,
                }
            )

        elif content_id == "POPULAR_ALBUMS":
            title = (data.get("name") or "").strip()
            artist_items = (data.get("artists") or {}).get("items") or []
            artists = [
                {
                    "id": extract_id(a.get("uri") or ""),
                    "name": ((a.get("profile") or {}).get("name") or "").strip(),
                }
                for a in artist_items
                if ((a.get("profile") or {}).get("name") or "").strip()
            ]
            art = best_image((data.get("coverArt") or {}).get("sources"))
            if not title or not artists:
                continue
            parsed.append(
                {
                    "rank": idx,
                    "id": item_id,
                    "title": title,
                    "artists": artists,
                    "artworkUrl": art,
                }
            )

        elif content_id == "POPULAR_ARTISTS":
            name = ((data.get("profile") or {}).get("name") or "").strip()
            art = best_image(
                ((data.get("visuals") or {}).get("avatarImage") or {}).get("sources")
            )
            if not name:
                continue
            parsed.append(
                {
                    "rank": idx,
                    "id": item_id,
                    "name": name,
                    "artworkUrl": art,
                }
            )

    return parsed


def main() -> int:
    result = {
        "fetchedAt": datetime.now(timezone.utc).isoformat(),
        "songs": [],
        "albums": [],
        "artists": [],
    }
    captured: dict[str, dict] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1280, "height": 900},
            locale="en-US",
        )
        page = context.new_page()

        def handle_response(resp):
            if "api-partner.spotify.com/pathfinder/v2/query" not in resp.url:
                return
            if resp.status != 200:
                return
            try:
                body = resp.json()
            except Exception:
                return
            ch = (body.get("data") or {}).get("countryHubContent") or {}
            cid = ch.get("contentId")
            items = (ch.get("items") or {}).get("items")
            if cid and isinstance(items, list) and len(items) > 0:
                captured[cid] = body

        page.on("response", handle_response)

        for slug, content_id, field_name in TARGETS:
            url = f"https://open.spotify.com/popular-all/{slug}"
            page.goto(url, wait_until="domcontentloaded", timeout=30000)
            waited_ms = 0
            while content_id not in captured and waited_ms < 20000:
                page.wait_for_timeout(500)
                waited_ms += 500
            if content_id in captured:
                result[field_name] = parse_items(content_id, captured[content_id])
            else:
                sys.stderr.write(f"WARN: did not capture {content_id} from {url}\n")

        browser.close()

    print(json.dumps(result))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
