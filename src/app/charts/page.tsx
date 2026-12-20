import React from "react";
import Link from "next/link";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { getChartPageData, getNavigationShellData } from "@/lib/queries";
import { getPublishedYouTubeChart } from "@/lib/youtube-ingestion";
import { getAllTimeChart } from "@/lib/all-time-streams";
import type { YouTubeSourceKey } from "@/lib/connectors/serpapi-youtube";
import type { AllTimeCategory, AllTimePlatform } from "@/lib/all-time-streams";

export const dynamic = "force-dynamic";

interface ChartDirectoryTile {
  title: string;
  subtitle?: string;
  href: string;
  covers: (string | null)[];
}

interface ChartDirectorySection {
  id: string;
  heading: string;
  tiles: ChartDirectoryTile[];
}

function padCovers(urls: (string | null | undefined)[]): (string | null)[] {
  const clean = urls.filter((u): u is string => Boolean(u && u.trim())).slice(0, 4);
  while (clean.length < 4) clean.push(null as unknown as string);
  return clean;
}

function getDspCovers(
  mode: "all-dsp" | "individual-dsp",
  category: "songs" | "albums" | "artists",
  period: "daily" | "weekly",
  dspSlug?: string
): (string | null)[] {
  try {
    const chartSlug =
      mode === "all-dsp" ? `all_dsp_${category}` : `${dspSlug}_${category}`;
    const snap = getChartPageData({
      chartSlug,
      periodType: period,
      scope: "tanzanian",
    });
    return padCovers(snap.entries.slice(0, 4).map((e) => e.artwork_url));
  } catch {
    return [null, null, null, null];
  }
}

function getYouTubeCovers(sourceKey: YouTubeSourceKey): (string | null)[] {
  try {
    const chart = getPublishedYouTubeChart(sourceKey);
    if (!chart) return [null, null, null, null];
    return padCovers(chart.entries.slice(0, 4).map((e) => e.thumbnailUrl));
  } catch {
    return [null, null, null, null];
  }
}

function getAllTimeCovers(
  platform: AllTimePlatform,
  category: AllTimeCategory
): (string | null)[] {
  try {
    const chart = getAllTimeChart(platform, category);
    return padCovers(chart.entries.slice(0, 4).map((e) => e.artworkUrl));
  } catch {
    return [null, null, null, null];
  }
}

export default function ChartsDirectoryPage() {
  const nav = getNavigationShellData();

  const sections: ChartDirectorySection[] = [
    {
      id: "official-bongo-charts",
      heading: "Official Bongo Charts",
      tiles: [
        {
          title: "Top 50 Songs",
          subtitle: "Weekly",
          href: "/charts/all-dsp/songs?period=weekly",
          covers: getDspCovers("all-dsp", "songs", "weekly"),
        },
        {
          title: "Top 50 Songs",
          subtitle: "Daily",
          href: "/charts/all-dsp/songs?period=daily",
          covers: getDspCovers("all-dsp", "songs", "daily"),
        },
        {
          title: "Top 50 Albums / EPs",
          subtitle: "Weekly",
          href: "/charts/all-dsp/albums?period=weekly",
          covers: getDspCovers("all-dsp", "albums", "weekly"),
        },
        {
          title: "Top 25 Artists",
          subtitle: "Weekly",
          href: "/charts/all-dsp/artists?period=weekly",
          covers: getDspCovers("all-dsp", "artists", "weekly"),
        },
      ],
    },
    {
      id: "apple-music",
      heading: "Apple Music Tanzania",
      tiles: [
        {
          title: "Top 50 Songs",
          subtitle: "Daily",
          href: "/charts/dsp/apple-music/songs?period=daily",
          covers: getDspCovers("individual-dsp", "songs", "daily", "apple_music"),
        },
        {
          title: "Top 50 Songs",
          subtitle: "Weekly",
          href: "/charts/dsp/apple-music/songs?period=weekly",
          covers: getDspCovers("individual-dsp", "songs", "weekly", "apple_music"),
        },
        {
          title: "Top 25 Albums / EPs",
          subtitle: "Daily",
          href: "/charts/dsp/apple-music/albums?period=daily",
          covers: getDspCovers("individual-dsp", "albums", "daily", "apple_music"),
        },
        {
          title: "Top 25 Albums / EPs",
          subtitle: "Weekly",
          href: "/charts/dsp/apple-music/albums?period=weekly",
          covers: getDspCovers("individual-dsp", "albums", "weekly", "apple_music"),
        },
        {
          title: "Top 25 Artists",
          subtitle: "Weekly",
          href: "/charts/dsp/apple-music/artists?period=weekly",
          covers: getDspCovers("individual-dsp", "artists", "weekly", "apple_music"),
        },
      ],
    },
    {
      id: "youtube",
      heading: "YouTube Tanzania",
      tiles: [
        {
          title: "Top 50 Songs",
          subtitle: "Weekly",
          href: "/charts/youtube/songs",
          covers: getYouTubeCovers("youtube_songs_weekly_tz"),
        },
        {
          title: "Top 25 Artists",
          subtitle: "Weekly",
          href: "/charts/youtube/artists",
          covers: getYouTubeCovers("youtube_artists_weekly_tz"),
        },
        {
          title: "Top 50 Music Videos",
          subtitle: "Daily",
          href: "/charts/youtube/videos-daily",
          covers: getYouTubeCovers("youtube_videos_daily_tz"),
        },
        {
          title: "Top 50 Music Videos",
          subtitle: "Weekly",
          href: "/charts/youtube/videos-weekly",
          covers: getYouTubeCovers("youtube_videos_weekly_tz"),
        },
      ],
    },
    {
      id: "audiomack",
      heading: "Audiomack Tanzania",
      tiles: [
        {
          title: "Top 50 Songs",
          subtitle: "Weekly",
          href: "/charts/dsp/audiomack/songs?period=weekly",
          covers: getDspCovers("individual-dsp", "songs", "weekly", "audiomack"),
        },
        {
          title: "Top 25 Artists",
          subtitle: "Weekly",
          href: "/charts/dsp/audiomack/artists?period=weekly",
          covers: getDspCovers("individual-dsp", "artists", "weekly", "audiomack"),
        },
      ],
    },
    {
      id: "all-time",
      heading: "All-Time Most Streamed",
      tiles: [
        {
          title: "Bongo All-Time Songs",
          subtitle: "All-DSP",
          href: "/charts/all-time/all-dsp/songs",
          covers: getAllTimeCovers("all_dsp", "songs"),
        },
        {
          title: "Bongo All-Time Albums",
          subtitle: "All-DSP",
          href: "/charts/all-time/all-dsp/albums",
          covers: getAllTimeCovers("all_dsp", "albums"),
        },
        {
          title: "Bongo All-Time Artists",
          subtitle: "All-DSP",
          href: "/charts/all-time/all-dsp/artists",
          covers: getAllTimeCovers("all_dsp", "artists"),
        },
        {
          title: "YouTube Most Viewed Songs",
          subtitle: "All-Time",
          href: "/charts/all-time/youtube/songs",
          covers: getAllTimeCovers("youtube", "songs"),
        },
        {
          title: "YouTube Most Viewed Artists",
          subtitle: "All-Time",
          href: "/charts/all-time/youtube/artists",
          covers: getAllTimeCovers("youtube", "artists"),
        },
        {
          title: "Audiomack All-Time Songs",
          subtitle: "All-Time",
          href: "/charts/all-time/audiomack/songs",
          covers: getAllTimeCovers("audiomack", "songs"),
        },
        {
          title: "Audiomack All-Time Artists",
          subtitle: "All-Time",
          href: "/charts/all-time/audiomack/artists",
          covers: getAllTimeCovers("audiomack", "artists"),
        },
      ],
    },
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell oc-dir-page" style={{ flex: 1 }}>
        {/* Intro Prose */}
        <section className="oc-dir-intro">
          <h1 className="oc-dir-h1">The Official Bongo Charts</h1>
          <p className="oc-dir-lead">
            Welcome to Tanzania&apos;s Official Music Charts. Explore weekly, daily, and all-time
            rankings across Apple Music, YouTube, Audiomack, and our combined All-DSP Bongo Charts.
          </p>
        </section>

        {/* Two Prominent Cobalt Feature Tiles */}
        <section className="oc-dir-hero-grid" aria-label="Featured charts">
          <Link href="/charts/all-dsp/songs?period=weekly" className="oc-dir-hero-tile">
            <span className="oc-dir-hero-title">Official Bongo Top 50 Songs</span>
            <span className="oc-dir-hero-arrow" aria-hidden="true">→</span>
          </Link>
          <Link href="/charts/all-dsp/albums?period=weekly" className="oc-dir-hero-tile">
            <span className="oc-dir-hero-title">Official Bongo Top 50 Albums</span>
            <span className="oc-dir-hero-arrow" aria-hidden="true">→</span>
          </Link>
        </section>

        {/* Grouped Chart Sections with 2x2 Cover Collages */}
        {sections.map((section, idx) => (
          <React.Fragment key={section.id}>
            {idx > 0 && <hr className="oc-dir-divider" />}
            <section className="oc-dir-section" aria-labelledby={section.id}>
              <h2 id={section.id} className="oc-dir-section-title">
                {section.heading}
              </h2>

              <div className="oc-dir-grid">
                {section.tiles.map((tile) => (
                  <Link
                    key={tile.href}
                    href={tile.href}
                    className="oc-dir-card"
                  >
                    <ol className="oc-dir-collage">
                      {tile.covers.map((src, i) => (
                        <li key={i} className="oc-dir-collage-cell">
                          {src ? (
                            <img
                              src={src}
                              alt={`${tile.title} #${i + 1}`}
                              loading="lazy"
                            />
                          ) : (
                            <div
                              className={`oc-dir-collage-fallback ${
                                i % 2 === 0 ? "alt-a" : "alt-b"
                              }`}
                            />
                          )}
                        </li>
                      ))}
                    </ol>
                    <div className="oc-dir-card-title">{tile.title}</div>
                    {tile.subtitle && (
                      <div className="oc-dir-card-sub">{tile.subtitle}</div>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          </React.Fragment>
        ))}

        <AdSlot slotId="charts-directory-footer" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
