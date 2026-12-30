"use client";

import React, { useEffect, useState } from "react";
import type { DspIntegrationRecord } from "@/lib/dsp-registry";
import { MailingListForm } from "./MailingListForm";
import TuckPileFooter, { type TuckColumn, type TuckPhoto } from "./ui/tuck-pile-footer";

const FALLBACK_PHOTOS: TuckPhoto[] = [
  { src: "/images/tanzania-music-hero.jpg", alt: "#1 Song on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "#1 Album on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "#1 Artist on Bongo Charts" },
  { src: "/images/tanzania-music-hero.jpg", alt: "#1 Music Video on YouTube Tanzania" },
];

export function Footer({ enabledDsps }: { enabledDsps: DspIntegrationRecord[] }) {
  const [photos, setPhotos] = useState<TuckPhoto[]>(FALLBACK_PHOTOS);

  useEffect(() => {
    let active = true;
    fetch("/api/footer-covers")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.photos) && data.photos.length === 4) {
          setPhotos(data.photos);
        }
      })
      .catch(() => {
        // Keep fallback silently
      });
    return () => {
      active = false;
    };
  }, []);

  const dspLinks = enabledDsps.map((dsp) => ({
    label: `${dsp.name} Tanzania`,
    href:
      dsp.dsp_slug === "youtube"
        ? "/charts/youtube/songs"
        : `/charts/dsp/${dsp.route_slug}/${dsp.supported_categories[0] || "songs"}`,
  }));

  const columns: TuckColumn[] = [
    {
      title: "Official Charts",
      links: [
        { label: "All Charts Directory", href: "/charts" },
        { label: "Tanzanian Artists", href: "/artists" },
        { label: "Bongo Top 50 Songs", href: "/charts/all-dsp/songs?period=weekly" },
        { label: "Bongo Top 50 Albums / EPs", href: "/charts/all-dsp/albums?period=weekly" },
        { label: "Bongo Top 25 Artists", href: "/charts/all-dsp/artists?period=weekly" },
      ],
    },
    {
      title: "Verified DSPs",
      links:
        dspLinks.length > 0
          ? dspLinks
          : [
              { label: "Apple Music Tanzania", href: "/charts/dsp/apple-music/songs?period=daily" },
              { label: "YouTube Tanzania", href: "/charts/youtube/songs" },
              { label: "Audiomack Tanzania", href: "/charts/dsp/audiomack/songs?period=weekly" },
            ],
    },
    {
      title: "All-Time & Info",
      links: [
        { label: "Most Streamed Songs", href: "/charts/all-time/all-dsp/songs" },
        { label: "Most Streamed Artists", href: "/charts/all-time/all-dsp/artists" },
        { label: "Submit Profile", href: "/submit" },
        { label: "About Us", href: "/about" },
        { label: "Contact", href: "/contact" },
        { label: "Privacy Policy", href: "/privacy-policy" },
      ],
    },
  ];

  return (
    <TuckPileFooter
      headline={["Tanzania's Official", "Music Charts."]}
      intro="Independent music-industry chart publication documenting the songs, albums, EPs, and artists shaping Tanzania's music landscape — updated daily and every Friday."
      photos={photos}
      note={["Bongo Charts", "Dar es Salaam, EAT", "Lift me to send", "us a message"]}
      email="info@bongo-chart.com"
      columns={columns}
      tagline={["Verified Rankings.", "Tanzanian Music.", `© ${new Date().getFullYear()} Bongo Charts.`]}
      height="640px"
      brandExtra={<MailingListForm />}
    />
  );
}
