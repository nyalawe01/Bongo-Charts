import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { AdSlot } from "@/components/AdSlot";
import {
  CreatorsDirectoryClient,
  type CreatorChartCard,
} from "@/components/CreatorsDirectoryClient";
import { getNavigationShellData } from "@/lib/queries";
import {
  INSTAGRAM_CREATOR_CHARTS,
  getInstagramCreatorChartPublic,
  getPublicTrackedCreators,
} from "@/lib/creators-queries";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Creator Charts — Instagram Tanzania | Bongo Charts",
  description:
    "Official Bongo Charts creator rankings for Tanzania starting with Instagram — Most Followed, Most Viewed Daily, Most Viewed Weekly, and Fastest Rising creators.",
};

export default function CreatorsPage() {
  const nav = getNavigationShellData();
  const trackedCreators = getPublicTrackedCreators();
  const variants: Array<"dark" | "elevated" | "amber"> = [
    "dark",
    "elevated",
    "amber",
    "dark",
  ];

  let hasLiveData = false;
  let categories: string[] = [];

  const cards: CreatorChartCard[] = INSTAGRAM_CREATOR_CHARTS.map((meta, idx) => {
    const data = getInstagramCreatorChartPublic(meta.slug);
    if (data.entries.length > 0) hasLiveData = true;
    if (categories.length === 0 && data.categories.length > 0) {
      categories = data.categories;
    }
    const first = data.entries[0];
    return {
      slug: meta.slug,
      title: meta.title,
      description: meta.description,
      cadence: meta.cadence,
      href: `/creators/instagram/${meta.slug}`,
      variant: variants[idx % variants.length],
      topper: first
        ? {
            name: first.name,
            subtitle: `@${first.handle} · ${first.category}`,
            avatarUrl: first.avatarUrl,
          }
        : null,
    };
  });

  if (categories.length === 0) {
    categories = Array.from(new Set(trackedCreators.map((c) => c.category))).sort();
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main className="page-shell tt-charts-hub" style={{ flex: 1 }}>
        <CreatorsDirectoryClient
          cards={cards}
          trackedCreators={trackedCreators}
          categories={categories}
          hasLiveData={hasLiveData}
        />

        <AdSlot
          slotId="creators-directory-footer"
          label="Advertisement"
          format="horizontal"
        />
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
