import type { MetadataRoute } from "next";
import { getAllVerifiedArtistSlugs } from "@/lib/artist-profiles";

const BASE_URL = "https://www.bongo-chart.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const routes: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }> = [
    { path: "/", changeFrequency: "daily", priority: 1.0 },
    { path: "/charts", changeFrequency: "daily", priority: 0.95 },
    { path: "/artists", changeFrequency: "daily", priority: 0.92 },
    { path: "/charts/all-dsp/songs?period=weekly", changeFrequency: "weekly", priority: 0.95 },
    { path: "/charts/all-dsp/songs?period=daily", changeFrequency: "daily", priority: 0.9 },
    { path: "/charts/all-dsp/albums?period=weekly", changeFrequency: "weekly", priority: 0.9 },
    { path: "/charts/all-dsp/artists?period=weekly", changeFrequency: "weekly", priority: 0.9 },
    { path: "/charts/dsp/apple-music/songs?period=daily", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/dsp/apple-music/songs?period=weekly", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/dsp/apple-music/albums?period=weekly", changeFrequency: "weekly", priority: 0.8 },
    { path: "/charts/dsp/apple-music/artists?period=weekly", changeFrequency: "weekly", priority: 0.8 },
    { path: "/charts/youtube/songs", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/youtube/artists", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/youtube/videos-daily", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/youtube/videos-weekly", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/all-time/all-dsp/songs", changeFrequency: "daily", priority: 0.9 },
    { path: "/charts/all-time/all-dsp/artists", changeFrequency: "daily", priority: 0.9 },
    { path: "/charts/all-time/youtube/songs", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/youtube/artists", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/audiomack/songs", changeFrequency: "daily", priority: 0.8 },
    { path: "/charts/all-time/audiomack/artists", changeFrequency: "daily", priority: 0.8 },
    { path: "/charts/all-time/spotify/songs", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/spotify/artists", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/boomplay/artists", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/boomplay/albums", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/all-time/boomplay/songs", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/dsp/boomplay/songs?period=weekly", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/dsp/boomplay/songs?period=daily", changeFrequency: "daily", priority: 0.85 },
    { path: "/charts/dsp/boomplay/albums?period=weekly", changeFrequency: "weekly", priority: 0.8 },
    { path: "/charts/dsp/boomplay/artists?period=weekly", changeFrequency: "weekly", priority: 0.8 },
    { path: "/charts/dsp/spotify/songs?period=weekly", changeFrequency: "weekly", priority: 0.85 },
    { path: "/charts/dsp/spotify/albums?period=weekly", changeFrequency: "weekly", priority: 0.8 },
    { path: "/charts/dsp/spotify/artists?period=weekly", changeFrequency: "weekly", priority: 0.85 },
    { path: "/submit", changeFrequency: "monthly", priority: 0.7 },
    { path: "/about", changeFrequency: "monthly", priority: 0.6 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
    { path: "/privacy-policy", changeFrequency: "monthly", priority: 0.5 },
  ];

  const staticEntries: MetadataRoute.Sitemap = routes.map((r) => ({
    url: `${BASE_URL}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));

  let artistEntries: MetadataRoute.Sitemap = [];
  try {
    artistEntries = getAllVerifiedArtistSlugs().map((a) => ({
      url: `${BASE_URL}/artists/${a.slug}`,
      lastModified: a.updatedAt ? new Date(a.updatedAt) : now,
      changeFrequency: "daily",
      priority: 0.8,
    }));
  } catch {
    // Non-fatal if DB unavailable during build step
  }

  return [...staticEntries, ...artistEntries];
}
