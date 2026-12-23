import { HomepageView, type HomepageChartPreviewCard } from "@/components/HomepageView";
import type { HeroSlide } from "@/components/HeroCarousel";
import { ChartScope, getChartPageData, getHomepageData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";
import { getAllTimeChartAsync } from "@/lib/all-time-streams";
import { getVerifiedArtistAvatarMap, resolveArtistAvatar } from "@/lib/artist-avatars";

export const revalidate = 300;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const sp = await searchParams;
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const data = getHomepageData(scope);

  const heroSlides: HeroSlide[] = [];

  // 1. Top #1 Song on Apple Music Today
  const appleDaily = getChartPageData({
    chartSlug: "apple_music_songs",
    periodType: "daily",
    scope,
  });
  const topAppleSong = appleDaily.entries[0] || data.dspPreviews.apple_music?.songs[0];
  if (topAppleSong) {
    heroSlides.push({
      id: "top-apple-song",
      bannerTitle: "NO. 1 SONG · APPLE MUSIC TODAY",
      itemTitle: topAppleSong.display_title,
      itemSubtitle: topAppleSong.display_artist,
      statLine: `#1 on Apple Music Tanzania · Peak #${topAppleSong.peak_rank}`,
      artworkUrl: topAppleSong.artwork_url,
      href: `/charts/dsp/apple-music/songs?period=daily&scope=${scope}`,
      ctaLabel: "View Apple Music Top 50 →",
      dspSlug: "apple_music",
    });
  }

  // 2. Top #1 Music Video Today (YouTube Daily)
  try {
    const ytDaily = await getPublishedYouTubeChart("youtube_videos_daily_tz");
    const topVideo = ytDaily?.entries?.[0];
    if (topVideo) {
      heroSlides.push({
        id: "top-yt-video",
        bannerTitle: "NO. 1 MUSIC VIDEO · YOUTUBE TODAY",
        itemTitle: topVideo.title,
        itemSubtitle: topVideo.artist,
        statLine: topVideo.views
          ? `#1 on YouTube Tanzania · ${topVideo.views.toLocaleString()} views`
          : `#1 on YouTube Tanzania Music Videos Daily`,
        artworkUrl: topVideo.thumbnailUrl,
        href: "/charts/youtube/videos-daily",
        ctaLabel: "View YouTube Videos Daily →",
        dspSlug: "youtube",
      });
    }
  } catch {
    // Fallback silently if YouTube daily snapshot is unavailable
  }

  // 3. Top #1 Artist Today
  const topArtist = data.featured.artists[0];
  if (topArtist) {
    heroSlides.push({
      id: "top-artist",
      bannerTitle: "NO. 1 ARTIST TODAY · BONGO CHARTS",
      itemTitle: topArtist.display_title,
      itemSubtitle: `${topArtist.dsp_breakdown.chartingSongs ?? 0} charting songs · ${topArtist.total_points.toFixed(1)} pts`,
      statLine: `#1 on Bongo Top 25 Artists · Peak #${topArtist.peak_rank}`,
      artworkUrl: topArtist.artwork_url,
      href: `/charts/all-dsp/artists?scope=${scope}`,
      ctaLabel: "View Bongo Top 25 Artists →",
    });
  }

  // 4. New Entry — Song (Top 10 Debut on first entry)
  const newTop10Song =
    appleDaily.entries.find(
      (e) => e.rank <= 10 && e.last_week_rank == null && e.weeks_on_chart <= 1
    ) ||
    data.featured.songs.find(
      (e) => e.rank <= 10 && e.last_week_rank == null && e.weeks_on_chart <= 1
    );
  if (newTop10Song) {
    heroSlides.push({
      id: "new-entry-song",
      bannerTitle: "HOTTEST NEW ENTRY · SONG (TOP 10 DEBUT)",
      itemTitle: newTop10Song.display_title,
      itemSubtitle: newTop10Song.display_artist,
      statLine: `Debuts at #${newTop10Song.rank} on its first chart entry`,
      artworkUrl: newTop10Song.artwork_url,
      href: `/charts/all-dsp/songs?scope=${scope}`,
      ctaLabel: "View Bongo Top 50 Songs →",
    });
  }

  // 5. New Entry — Album / EP (Top 10 Debut on first entry)
  const newTop10Album = data.featured.albums.find(
    (e) => e.rank <= 10 && e.last_week_rank == null && e.weeks_on_chart <= 1
  );
  if (newTop10Album) {
    heroSlides.push({
      id: "new-entry-album",
      bannerTitle: "HOTTEST NEW ENTRY · ALBUM / EP (TOP 10 DEBUT)",
      itemTitle: newTop10Album.display_title,
      itemSubtitle: newTop10Album.display_artist,
      statLine: `Debuts at #${newTop10Album.rank} on its first chart entry`,
      artworkUrl: newTop10Album.artwork_url,
      href: `/charts/all-dsp/albums?scope=${scope}`,
      ctaLabel: "View Bongo Top 50 Albums →",
    });
  }

  // 6. New Entry — Artist (Top 10 Debut on first entry)
  const newTop10Artist = data.featured.artists.find(
    (e) => e.rank <= 10 && e.last_week_rank == null && e.weeks_on_chart <= 1
  );
  if (newTop10Artist) {
    heroSlides.push({
      id: "new-entry-artist",
      bannerTitle: "HOTTEST NEW ENTRY · ARTIST (TOP 10 DEBUT)",
      itemTitle: newTop10Artist.display_title,
      itemSubtitle: `${newTop10Artist.dsp_breakdown.chartingSongs ?? 0} charting songs`,
      statLine: `Debuts at #${newTop10Artist.rank} on Bongo Top 25 Artists`,
      artworkUrl: newTop10Artist.artwork_url,
      href: `/charts/all-dsp/artists?scope=${scope}`,
      ctaLabel: "View Bongo Top 25 Artists →",
    });
  }

  // Build extra chart shortcut previews (All-Time + YouTube Music Videos Daily)
  const extraPreviews: HomepageChartPreviewCard[] = [];
  const [atSongs, atArtists, avatarMap] = await Promise.all([
    getAllTimeChartAsync("all_dsp", "songs").catch(() => null),
    getAllTimeChartAsync("all_dsp", "artists").catch(() => null),
    getVerifiedArtistAvatarMap().catch(() => new Map<string, string>()),
  ]);

  if (atSongs && atSongs.entries.length > 0) {
    extraPreviews.push({
      id: "all-time-songs",
      title: "All-Time Most Streamed Songs",
      href: "/charts/all-time/all-dsp/songs",
      items: atSongs.entries.slice(0, 5).map((e) => ({
        id: String(e.id),
        rank: e.rank,
        previousRank: e.previousRank,
        title: e.title,
        subtitle: e.artist,
        artworkUrl: e.artworkUrl,
      })),
    });
  }

  if (atArtists && atArtists.entries.length > 0) {
    extraPreviews.push({
      id: "all-time-artists",
      title: "All-Time Most Streamed Artists",
      href: "/charts/all-time/all-dsp/artists",
      items: atArtists.entries.slice(0, 5).map((e) => ({
        id: String(e.id),
        rank: e.rank,
        previousRank: e.previousRank,
        title: e.title,
        subtitle: `${(e.totalStreams / 1_000_000).toFixed(1)}M total views`,
        artworkUrl: resolveArtistAvatar(e.title, e.artworkUrl, avatarMap),
      })),
    });
  }

  try {
    const ytVideosDaily = getPublishedYouTubeChart("youtube_videos_daily_tz");
    if (ytVideosDaily && ytVideosDaily.entries.length > 0) {
      extraPreviews.push({
        id: "yt-videos-daily",
        title: "YouTube Music Videos · Daily",
        href: "/charts/youtube/videos-daily",
        items: ytVideosDaily.entries.slice(0, 5).map((e) => ({
          id: `ytvd-${e.rank}`,
          rank: e.rank,
          previousRank: e.previousRank,
          title: e.title,
          subtitle: e.artist,
          artworkUrl: e.thumbnailUrl,
        })),
      });
    }
  } catch {
    // ignore
  }

  return <HomepageView data={data} heroSlides={heroSlides} extraPreviews={extraPreviews} />;
}
