import { NextResponse } from "next/server";
import { getChartPageData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";

export const dynamic = "force-dynamic";

export async function GET() {
  const photos: Array<{ src: string; alt: string; position?: string }> = [];

  try {
    const topSongs = getChartPageData({
      chartSlug: "all_dsp_songs",
      periodType: "weekly",
      scope: "tanzanian",
    });
    const no1Song = topSongs.entries[0];
    if (no1Song?.artwork_url) {
      photos.push({
        src: no1Song.artwork_url,
        alt: `#1 Song: ${no1Song.display_title} — ${no1Song.display_artist}`,
      });
    }
  } catch {
    // ignore
  }

  try {
    const topAlbums = getChartPageData({
      chartSlug: "all_dsp_albums",
      periodType: "weekly",
      scope: "tanzanian",
    });
    const no1Album = topAlbums.entries[0];
    if (no1Album?.artwork_url) {
      photos.push({
        src: no1Album.artwork_url,
        alt: `#1 Album: ${no1Album.display_title} — ${no1Album.display_artist}`,
      });
    }
  } catch {
    // ignore
  }

  try {
    const topArtists = getChartPageData({
      chartSlug: "all_dsp_artists",
      periodType: "weekly",
      scope: "tanzanian",
    });
    const no1Artist = topArtists.entries[0];
    if (no1Artist?.artwork_url) {
      photos.push({
        src: no1Artist.artwork_url,
        alt: `#1 Artist: ${no1Artist.display_title}`,
        position: "50% 20%",
      });
    }
  } catch {
    // ignore
  }

  try {
    const ytDaily = getPublishedYouTubeChart("youtube_videos_daily_tz");
    const no1Video = ytDaily?.entries?.[0];
    if (no1Video?.thumbnailUrl) {
      photos.push({
        src: no1Video.thumbnailUrl,
        alt: `#1 YouTube Video: ${no1Video.title} — ${no1Video.artist}`,
      });
    }
  } catch {
    // ignore
  }

  // Ensure we always return 4 photos using fallback if any chart is empty
  while (photos.length < 4) {
    photos.push({
      src: "/images/tanzania-music-hero.jpg",
      alt: "Bongo Charts Tanzania",
    });
  }

  return NextResponse.json(
    { photos: photos.slice(0, 4) },
    {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
