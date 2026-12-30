import React from "react";
import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import { ArtistsDirectoryClient } from "@/components/ArtistsDirectoryClient";
import { getArtistDirectoryList } from "@/lib/artist-profiles";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Tanzanian Artists Directory — Profiles & Cross-DSP Stats | Bongo Charts",
  description:
    "Explore verified Tanzanian recording artists on Bongo Charts. Compare YouTube views, Spotify monthly listeners, Audiomack plays, and live chart rankings across every platform.",
};

export default async function ArtistsDirectoryPage() {
  const nav = getNavigationShellData();
  const artists = await getArtistDirectoryList();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav
        enabledDsps={nav.enabledDsps}
        pendingMatches={nav.pendingMatches}
        latestPublicationDate={nav.latestPublicationDate}
        latestEditionStatus={nav.latestEditionStatus}
      />

      <main className="page-shell" style={{ flex: 1 }}>
        <ArtistsDirectoryClient artists={artists} />
        <AdSlot slotId="artists-directory-footer" label="Advertisement" format="horizontal" />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
