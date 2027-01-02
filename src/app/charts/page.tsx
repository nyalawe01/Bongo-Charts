import React from "react";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import {
  ChartsDirectoryClient,
  type ChartDirectoryTab,
  type ChartTopper,
} from "@/components/ChartsDirectoryClient";
import { getChartPageData, getNavigationShellData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";
import { getAllTimeChartAsync } from "@/lib/all-time-streams";
import {
  getVerifiedArtistAvatarMap,
  resolveArtistAvatar,
} from "@/lib/artist-avatars";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";
import type { AllTimeCategory, AllTimePlatform } from "@/lib/all-time-streams";

export const revalidate = 300;

interface ChartDirectoryCard {
  title: string;
  description: string;
  href: string;
  topper: ChartTopper | null;
  variant: "dark" | "elevated" | "amber";
}

interface ChartDirectorySection {
  id: string;
  heading: string;
  cards: ChartDirectoryCard[];
}

function formatMetric(n: number | null | undefined, unit: string): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B ${unit}`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M ${unit}`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K ${unit}`;
  return `${n.toLocaleString()} ${unit}`;
}

function getDspTopper(
  mode: "all-dsp" | "individual-dsp",
  category: "songs" | "albums" | "artists",
  period: "daily" | "weekly",
  avatarMap: Map<string, string>,
  dspSlug?: string
): ChartTopper | null {
  try {
    const chartSlug =
      mode === "all-dsp" ? `all_dsp_${category}` : `${dspSlug}_${category}`;
    const snap = getChartPageData({
      chartSlug,
      periodType: period,
      scope: "tanzanian",
    });
    const first = snap.entries[0];
    if (!first) return null;
    const imageUrl =
      category === "artists"
        ? resolveArtistAvatar(first.display_title, first.artwork_url, avatarMap)
        : first.artwork_url;
    const subtitle =
      category === "artists"
        ? "Current #1 Artist"
        : first.display_artist || "Tanzania #1";
    return {
      title: first.display_title,
      subtitle,
      imageUrl: imageUrl || null,
    };
  } catch {
    return null;
  }
}

function getYouTubeTopper(
  sourceKey: YouTubeSourceKey,
  avatarMap: Map<string, string>
): ChartTopper | null {
  try {
    const chart = getPublishedYouTubeChart(sourceKey);
    const first = chart?.entries[0];
    if (!chart || !first) return null;
    const isArtists = chart.source.chartType === "artists";
    const imageUrl = isArtists
      ? resolveArtistAvatar(first.title, first.thumbnailUrl, avatarMap)
      : first.thumbnailUrl;
    const subtitle = isArtists
      ? "YouTube #1 Artist"
      : first.artist || "YouTube #1";
    return {
      title: first.title,
      subtitle,
      imageUrl: imageUrl || null,
    };
  } catch {
    return null;
  }
}

async function getAllTimeTopper(
  platform: AllTimePlatform,
  category: AllTimeCategory,
  avatarMap: Map<string, string>
): Promise<ChartTopper | null> {
  try {
    const chart = await getAllTimeChartAsync(platform, category);
    const first = chart.entries[0];
    if (!first) return null;
    const imageUrl =
      category === "artists"
        ? resolveArtistAvatar(first.title, first.artworkUrl, avatarMap)
        : first.artworkUrl;
    const subtitle =
      category === "artists"
        ? "All-Time #1 Artist"
        : first.artist || "All-Time #1";
    return {
      title: first.title,
      subtitle,
      imageUrl: imageUrl || null,
    };
  } catch {
    return null;
  }
}

function ChartArrowIcon() {
  return (
    <div className="tt-card-arrow" aria-hidden="true">
      <svg
        width="1em"
        height="1em"
        viewBox="0 0 110 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="tt-arrow-svg"
      >
        <rect
          x="1.25"
          y="1.25"
          width="107.5"
          height="107.5"
          rx="25.75"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M43.573 42.474a2.72 2.72 0 0 1 .802-1.85 2.719 2.719 0 0 1 1.849-.802l21.974-.526a2.469 2.469 0 0 1 1.813.715 2.47 2.47 0 0 1 .714 1.812L70.2 63.797a2.723 2.723 0 0 1-.817 1.821 2.718 2.718 0 0 1-1.833.786 2.47 2.47 0 0 1-1.798-.699 2.466 2.466 0 0 1-.73-1.783l.376-15.723-21.724 21.724a2.72 2.72 0 0 1-1.85.802 2.469 2.469 0 0 1-1.812-.714 2.47 2.47 0 0 1-.715-1.813 2.719 2.719 0 0 1 .802-1.85l21.724-21.724-15.722.377a2.469 2.469 0 0 1-1.813-.715 2.469 2.469 0 0 1-.714-1.812Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

export default async function ChartsDirectoryPage() {
  const nav = getNavigationShellData();
  const avatarMap = await getVerifiedArtistAvatarMap();

  const [
    atAllSongs,
    atAllAlbums,
    atAllArtists,
    atYtSongs,
    atYtArtists,
    atAmSongs,
    atAmArtists,
    atSpSongs,
    atSpArtists,
    atSpAlbums,
  ] = await Promise.all([
    getAllTimeTopper("all_dsp", "songs", avatarMap),
    getAllTimeTopper("all_dsp", "albums", avatarMap),
    getAllTimeTopper("all_dsp", "artists", avatarMap),
    getAllTimeTopper("youtube", "songs", avatarMap),
    getAllTimeTopper("youtube", "artists", avatarMap),
    getAllTimeTopper("audiomack", "songs", avatarMap),
    getAllTimeTopper("audiomack", "artists", avatarMap),
    getAllTimeTopper("spotify", "songs", avatarMap),
    getAllTimeTopper("spotify", "artists", avatarMap),
    getAllTimeTopper("spotify", "albums", avatarMap),
  ]);

  const sections: ChartDirectorySection[] = [
    {
      id: "official-bongo-charts",
      heading: "Official Bongo Charts",
      cards: [
        {
          title: "Official Bongo Top 50 Songs",
          description:
            "Tanzania's flagship weekly standard music chart combining verified streaming across all major digital platforms.",
          href: "/charts/all-dsp/songs?period=weekly",
          topper: getDspTopper("all-dsp", "songs", "weekly", avatarMap),
          variant: "dark",
        },
        {
          title: "Official Bongo Top 50 Albums",
          description:
            "An aggregated weekly albums & EPs chart combining verified streaming performance across major platforms in Tanzania.",
          href: "/charts/all-dsp/albums?period=weekly",
          topper: getDspTopper("all-dsp", "albums", "weekly", avatarMap),
          variant: "elevated",
        },
        {
          title: "Official Top 25 Artists",
          description:
            "An aggregated weekly chart ranking the biggest Tanzanian artists across all tracked streaming platforms.",
          href: "/charts/all-dsp/artists?period=weekly",
          topper: getDspTopper("all-dsp", "artists", "weekly", avatarMap),
          variant: "amber",
        },
        {
          title: "Official Bongo Daily Top 50",
          description:
            "Daily snapshot of the fastest-moving Tanzanian songs across combined streaming services.",
          href: "/charts/all-dsp/songs?period=daily",
          topper: getDspTopper("all-dsp", "songs", "daily", avatarMap),
          variant: "dark",
        },
      ],
    },
    {
      id: "youtube",
      heading: "YouTube Tanzania",
      cards: [
        {
          title: "YouTube Top 50 Songs",
          description:
            "Weekly ranking of the most-played Tanzanian songs on YouTube across official audio and video streams.",
          href: "/charts/youtube/songs",
          topper: getYouTubeTopper("youtube_songs_weekly_tz", avatarMap),
          variant: "elevated",
        },
        {
          title: "YouTube Top 25 Artists",
          description:
            "Weekly ranking of the most-viewed Tanzanian recording artists on YouTube.",
          href: "/charts/youtube/artists",
          topper: getYouTubeTopper("youtube_artists_weekly_tz", avatarMap),
          variant: "dark",
        },
        {
          title: "YouTube Daily Music Videos",
          description:
            "The top 50 trending and most-watched Tanzanian music videos on YouTube updated daily.",
          href: "/charts/youtube/videos-daily",
          topper: getYouTubeTopper("youtube_videos_daily_tz", avatarMap),
          variant: "amber",
        },
        {
          title: "YouTube Weekly Music Videos",
          description:
            "The biggest Tanzanian official music videos on YouTube over the past 7 days.",
          href: "/charts/youtube/videos-weekly",
          topper: getYouTubeTopper("youtube_videos_weekly_tz", avatarMap),
          variant: "elevated",
        },
      ],
    },
    {
      id: "apple-music",
      heading: "Apple Music Tanzania",
      cards: [
        {
          title: "Apple Music Top 50 Songs (Daily)",
          description:
            "Daily top-performing Tanzanian songs on Apple Music Tanzania.",
          href: "/charts/dsp/apple-music/songs?period=daily",
          topper: getDspTopper("individual-dsp", "songs", "daily", avatarMap, "apple_music"),
          variant: "dark",
        },
        {
          title: "Apple Music Top 50 Songs (Weekly)",
          description:
            "Weekly aggregated ranking of the biggest Tanzanian songs on Apple Music.",
          href: "/charts/dsp/apple-music/songs?period=weekly",
          topper: getDspTopper("individual-dsp", "songs", "weekly", avatarMap, "apple_music"),
          variant: "elevated",
        },
        {
          title: "Apple Music Top 50 Albums (Daily)",
          description:
            "Daily top-performing Tanzanian albums and EPs on Apple Music Tanzania, updated daily from Apple's official chart.",
          href: "/charts/dsp/apple-music/albums?period=daily",
          topper: getDspTopper("individual-dsp", "albums", "daily", avatarMap, "apple_music"),
          variant: "amber",
        },
        {
          title: "Apple Music Top 25 Artists",
          description:
            "Weekly ranking of Tanzania's top-performing artists on Apple Music.",
          href: "/charts/dsp/apple-music/artists?period=weekly",
          topper: getDspTopper("individual-dsp", "artists", "weekly", avatarMap, "apple_music"),
          variant: "dark",
        },
      ],
    },
    {
      id: "spotify",
      heading: "Spotify Tanzania",
      cards: [
        {
          title: "Spotify Top 50 Songs (Tanzania)",
          description:
            "Trending Tanzanian songs on Spotify in Tanzania, updated daily from Spotify's official Tanzania chart.",
          href: "/charts/dsp/spotify/songs?period=daily",
          topper: getDspTopper("individual-dsp", "songs", "daily", avatarMap, "spotify"),
          variant: "amber",
        },
        {
          title: "Spotify Top 50 Albums (Tanzania)",
          description:
            "Most popular Tanzanian albums and EPs on Spotify in Tanzania, updated daily.",
          href: "/charts/dsp/spotify/albums?period=daily",
          topper: getDspTopper("individual-dsp", "albums", "daily", avatarMap, "spotify"),
          variant: "dark",
        },
        {
          title: "Spotify Top Artists (TZ & Monthly Listeners)",
          description:
            "Toggle between the most popular Tanzanian artists in Tanzania and exact live Spotify Monthly Listeners.",
          href: "/charts/dsp/spotify/artists",
          topper: getDspTopper("individual-dsp", "artists", "weekly", avatarMap, "spotify"),
          variant: "elevated",
        },
        {
          title: "Spotify All-Time Most Streamed Songs",
          description:
            "Top 50 most-streamed Tanzanian songs on Spotify ranked by verified total stream counts.",
          href: "/charts/all-time/spotify/songs",
          topper: atSpSongs,
          variant: "dark",
        },
        {
          title: "Spotify All-Time Most Streamed Artists",
          description:
            "Tanzanian artists ranked by combined verified Spotify total streams across solo and featured tracks.",
          href: "/charts/all-time/spotify/artists",
          topper: atSpArtists,
          variant: "elevated",
        },
        {
          title: "Spotify All-Time Most Streamed Albums",
          description:
            "Top Tanzanian albums and EPs on Spotify ranked by combined verified track stream counts.",
          href: "/charts/all-time/spotify/albums",
          topper: atSpAlbums,
          variant: "dark",
        },
      ],
    },
    {
      id: "audiomack",
      heading: "Audiomack Tanzania",
      cards: [
        {
          title: "Audiomack Top Songs",
          description:
            "Daily ranking of the top-performing Tanzanian songs on Audiomack.",
          href: "/charts/dsp/audiomack/songs?period=daily",
          topper: getDspTopper("individual-dsp", "songs", "daily", avatarMap, "audiomack"),
          variant: "elevated",
        },
        {
          title: "Audiomack Top Albums",
          description:
            "Daily ranking of the top-performing Tanzanian albums and EPs on Audiomack.",
          href: "/charts/dsp/audiomack/albums?period=daily",
          topper: getDspTopper("individual-dsp", "albums", "daily", avatarMap, "audiomack"),
          variant: "dark",
        },
        {
          title: "Audiomack Top 25 Artists",
          description:
            "Daily ranking of the top-performing Tanzanian artists on Audiomack.",
          href: "/charts/dsp/audiomack/artists?period=daily",
          topper: getDspTopper("individual-dsp", "artists", "daily", avatarMap, "audiomack"),
          variant: "elevated",
        },
      ],
    },
    {
      id: "boomplay",
      heading: "Boomplay Tanzania",
      cards: [
        {
          title: "Boomplay Top 50 Songs (Weekly)",
          description:
            "Official weekly ranking of Tanzania's top-streamed songs on Boomplay.",
          href: "/charts/dsp/boomplay/songs?period=weekly",
          topper: getDspTopper("individual-dsp", "songs", "weekly", avatarMap, "boomplay"),
          variant: "amber",
        },
        {
          title: "Boomplay Top 50 Songs (Daily)",
          description:
            "Daily Top 50 songs trending across Tanzania on Boomplay.",
          href: "/charts/dsp/boomplay/songs?period=daily",
          topper: getDspTopper("individual-dsp", "songs", "daily", avatarMap, "boomplay"),
          variant: "dark",
        },
        {
          title: "Boomplay Top 50 Albums",
          description:
            "Weekly ranking of the top-performing Tanzanian albums on Boomplay.",
          href: "/charts/dsp/boomplay/albums?period=weekly",
          topper: getDspTopper("individual-dsp", "albums", "weekly", avatarMap, "boomplay"),
          variant: "dark",
        },
        {
          title: "Boomplay Top 25 Artists",
          description:
            "Weekly ranking of the top-performing Tanzanian artists on Boomplay.",
          href: "/charts/dsp/boomplay/artists?period=weekly",
          topper: getDspTopper("individual-dsp", "artists", "weekly", avatarMap, "boomplay"),
          variant: "elevated",
        },
      ],
    },
    {
      id: "shazam",
      heading: "Shazam Tanzania",
      cards: [
        {
          title: "Shazam Top Songs",
          description:
            "Daily discovery chart ranking the Tanzanian songs most searched and identified across radio, clubs, and streets.",
          href: "/charts/dsp/shazam/songs?period=daily",
          topper: getDspTopper("individual-dsp", "songs", "daily", avatarMap, "shazam"),
          variant: "dark",
        },
        {
          title: "Shazam Top Artists",
          description:
            "Weekly ranking of the Tanzanian artists generating the strongest discovery momentum on Shazam.",
          href: "/charts/dsp/shazam/artists?period=weekly",
          topper: getDspTopper("individual-dsp", "artists", "weekly", avatarMap, "shazam"),
          variant: "elevated",
        },
      ],
    },
    {
      id: "all-time",
      heading: "All-Time Most Streamed",
      cards: [
        {
          title: "Boomplay Most Streamed Artists",
          description:
            "All-time lifetime Boomplay plays leaderboard for Tanzanian artists.",
          href: "/charts/all-time/boomplay/artists",
          topper: await getAllTimeTopper("boomplay", "artists", avatarMap),
          variant: "amber",
        },
        {
          title: "Boomplay Most Streamed Albums",
          description:
            "The most-streamed Tanzanian albums of all time on Boomplay.",
          href: "/charts/all-time/boomplay/albums",
          topper: await getAllTimeTopper("boomplay", "albums", avatarMap),
          variant: "dark",
        },
        {
          title: "Boomplay Most Streamed Songs",
          description:
            "The most-streamed Tanzanian songs of all time on Boomplay.",
          href: "/charts/all-time/boomplay/songs",
          topper: await getAllTimeTopper("boomplay", "songs", avatarMap),
          variant: "dark",
        },
        {
          title: "YouTube Most Viewed Artists",
          description:
            "All-time lifetime YouTube channel views leaderboard for Tanzanian artists across Bongo Flava, Gospel, and Hip-Hop.",
          href: "/charts/all-time/youtube/artists",
          topper: atYtArtists,
          variant: "amber",
        },
        {
          title: "YouTube Most Viewed Songs",
          description:
            "The most-watched Tanzanian music videos of all time on YouTube based on verified lifetime views.",
          href: "/charts/all-time/youtube/songs",
          topper: atYtSongs,
          variant: "dark",
        },
        {
          title: "Spotify Most Streamed Songs",
          description:
            "The highest-streaming Tanzanian songs of all time on Spotify based on verified stream counts.",
          href: "/charts/all-time/spotify/songs",
          topper: atSpSongs,
          variant: "elevated",
        },
        {
          title: "Spotify Most Streamed Artists",
          description:
            "Tanzanian artists with the highest combined Spotify streams across solo and featured hits.",
          href: "/charts/all-time/spotify/artists",
          topper: atSpArtists,
          variant: "dark",
        },
        {
          title: "Bongo All-Time Songs",
          description:
            "Combined all-time streaming leaderboard for the biggest Tanzanian songs across all platforms.",
          href: "/charts/all-time/all-dsp/songs",
          topper: atAllSongs,
          variant: "elevated",
        },
        {
          title: "Bongo All-Time Artists",
          description:
            "Combined all-time lifetime streaming ranking of Tanzania's biggest recording artists.",
          href: "/charts/all-time/all-dsp/artists",
          topper: atAllArtists,
          variant: "dark",
        },
        {
          title: "Bongo All-Time Albums",
          description:
            "The highest-streaming Tanzanian albums and EPs of all time across all tracked platforms.",
          href: "/charts/all-time/all-dsp/albums",
          topper: atAllAlbums,
          variant: "elevated",
        },
        {
          title: "Audiomack All-Time Songs",
          description:
            "The most-streamed Tanzanian songs of all time on Audiomack.",
          href: "/charts/all-time/audiomack/songs",
          topper: atAmSongs,
          variant: "dark",
        },
        {
          title: "Audiomack All-Time Artists",
          description:
            "The most-streamed Tanzanian artists of all time on Audiomack.",
          href: "/charts/all-time/audiomack/artists",
          topper: atAmArtists,
          variant: "amber",
        },
      ],
    },
  ];

  const tabs: ChartDirectoryTab[] = sections
    .map((s) => ({
      id: s.id,
      label:
        s.id === "official-bongo-charts"
          ? "Flagship"
          : s.id === "youtube"
          ? "YouTube"
          : s.id === "apple-music"
          ? "Apple Music"
          : s.id === "spotify"
          ? "Spotify"
          : s.id === "audiomack"
          ? "Audiomack"
          : s.id === "boomplay"
          ? "Boomplay"
          : s.id === "shazam"
          ? "Shazam"
          : "All-Time",
      cards: s.cards.filter((c) => c.topper !== null),
    }))
    .filter((t) => t.cards.length > 0);

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell tt-charts-hub" style={{ flex: 1 }}>
        <ChartsDirectoryClient tabs={tabs} />

        <AdSlot
          slotId="charts-directory-footer"
          label="Advertisement"
          format="horizontal"
        />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
