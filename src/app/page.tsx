import { HomepageView } from "@/components/HomepageView";
import { ChartScope, getHomepageData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string }>;
}) {
  const sp = await searchParams;
  const scope: ChartScope = sp.scope === "all_tz" ? "all_tz" : "tanzanian";
  const data = getHomepageData(scope);

  return <HomepageView data={data} />;
}
