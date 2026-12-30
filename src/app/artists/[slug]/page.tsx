import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { ArtistProfileClient } from "@/components/ArtistProfileClient";
import { getArtistProfileBySlug } from "@/lib/artist-profiles";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 300;

const SITE_ORIGIN = "https://www.bongo-chart.com";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getArtistProfileBySlug(slug);
  if (!profile) {
    return { title: "Artist Not Found — Bongo Charts" };
  }
  const rankBit =
    profile.flagshipStanding?.rank != null
      ? ` Currently #${profile.flagshipStanding.rank} on Bongo Top 25 Artists.`
      : "";
  return {
    title: `${profile.name} — Chart History, Streams & Stats | Bongo Charts`,
    description: `Official Bongo Charts profile for ${profile.name}.${rankBit} Track YouTube views, Spotify monthly listeners, Audiomack plays, and top songs & albums across every platform.`,
    openGraph: {
      title: `${profile.name} | Bongo Charts`,
      description: `Official Tanzania chart standings and cross-DSP stats for ${profile.name}.`,
      url: `${SITE_ORIGIN}/artists/${profile.slug}`,
      images: profile.artworkUrl ? [{ url: profile.artworkUrl }] : undefined,
    },
  };
}

export default async function ArtistProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = await getArtistProfileBySlug(slug);
  if (!profile) {
    notFound();
  }

  const nav = getNavigationShellData();

  const sameAs = [
    profile.externalLinks.spotify,
    profile.externalLinks.youtube,
    profile.externalLinks.appleMusic,
    profile.externalLinks.audiomack,
  ].filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "MusicGroup",
    name: profile.name,
    url: `${SITE_ORIGIN}/artists/${profile.slug}`,
    image: profile.artworkUrl || undefined,
    genre: profile.genres.length > 0 ? profile.genres : [profile.primaryGenre],
    foundingLocation: {
      "@type": "Country",
      name: "Tanzania",
    },
    sameAs: sameAs.length > 0 ? sameAs : undefined,
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      <main className="page-shell" style={{ flex: 1 }}>
        <ArtistProfileClient profile={profile} />
        <AdSlot slotId="artist-profile-footer" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
