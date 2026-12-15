/**
 * CLI / Cron entrypoint to trigger a live Tanzania multi-DSP sync against the running
 * Next.js server (or directly via API) every 6 hours.
 * Example crontab: 0 */6 * * * cd /home/antigravity/tz-music-charts && npm run sync:tz
 */
const baseUrl = process.env.CHART_APP_URL || "http://127.0.0.1:3000";

const res = await fetch(`${baseUrl}/api/sync`, { method: "POST" });
const json = await res.json();
if (!res.ok || !json.ok) {
  console.error("Sync failed:", json);
  process.exit(1);
}
console.log("Tanzania Multi-DSP Sync Complete:", JSON.stringify(json.summary, null, 2));
