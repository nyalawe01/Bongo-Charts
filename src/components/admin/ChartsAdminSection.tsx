"use client";

import React, { useEffect, useState } from "react";
import { AdminDataTable } from "./AdminDataTable";
import { PeriodCalendarPicker } from "./PeriodCalendarPicker";

interface ChartEntryRow {
  id: number;
  rank: number;
  last_week_rank: number | null;
  peak_rank: number;
  weeks_on_chart: number;
  movement_type: string;
  display_title: string;
  display_artist: string;
  dsp_count: number;
  total_points?: number;
}

export function ChartsAdminSection({
  mode,
}: {
  mode: "chart-management" | "chart-entries" | "chart-history";
}) {
  const [slug, setSlug] = useState("all_dsp_songs");
  const [periodType, setPeriodType] = useState<"weekly" | "daily" | "monthly">("weekly");
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [historyPeriodFilter, setHistoryPeriodFilter] = useState("");
  const [entries, setEntries] = useState<ChartEntryRow[]>([]);
  const [editions, setEditions] = useState<Array<{ period_key: string; reporting_start: string; reporting_end: string; publication_date: string; edition_status: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ chart: slug, periodType });
    if (selectedPeriod) params.set("week", selectedPeriod);
    fetch(`/api/charts?${params.toString()}`)
      .then((r) => r.json())
      .then((j) => {
        setEntries(j.entries || []);
        setEditions(j.availableEditions || []);
      })
      .finally(() => setLoading(false));
  }, [slug, periodType, selectedPeriod]);

  const editionKeys = editions.map((e) => e.period_key);

  if (mode === "chart-management") {
    const charts = [
      { id: "all_dsp_songs", name: "Official Bongo Top 50 Songs", type: "Flagship Aggregate", cadence: "Weekly (Fridays)" },
      { id: "all_dsp_albums", name: "Official Bongo Top 50 Albums", type: "Flagship Aggregate", cadence: "Weekly (Fridays)" },
      { id: "all_dsp_artists", name: "Official Bongo Top 25 Artists", type: "Flagship Aggregate", cadence: "Weekly (Fridays)" },
      { id: "apple_music_songs", name: "Apple Music Tanzania Top Songs", type: "DSP Native", cadence: "Daily" },
      { id: "apple_music_albums", name: "Apple Music Tanzania Top Albums", type: "DSP Native", cadence: "Daily" },
      { id: "spotify_songs", name: "Spotify Tanzania Songs", type: "DSP Native", cadence: "Daily / Weekly" },
      { id: "spotify_albums", name: "Spotify Tanzania Albums", type: "DSP Native", cadence: "Daily / Weekly" },
      { id: "spotify_artists", name: "Spotify Monthly Listeners Artists", type: "DSP Native", cadence: "Weekly" },
      { id: "audiomack_songs", name: "Audiomack Tanzania Top Songs", type: "DSP Native", cadence: "Weekly" },
      { id: "youtube_songs", name: "YouTube Tanzania Top Songs", type: "DSP Native", cadence: "Weekly" },
      { id: "shazam_songs", name: "Shazam Tanzania Top Songs", type: "Discovery Chart", cadence: "Daily" },
      { id: "boomplay_songs", name: "Boomplay Tanzania Top 100 Songs", type: "DSP Native (RapidAPI)", cadence: "Daily / Weekly" },
      { id: "boomplay_albums", name: "Boomplay Tanzania Top Albums", type: "DSP Native (RapidAPI)", cadence: "Weekly" },
      { id: "boomplay_artists", name: "Boomplay Tanzania Top Artists", type: "DSP Native (RapidAPI)", cadence: "Weekly" },
    ];
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Chart Management</h1>
            <p className="adm-page-sub">Directory of official flagship and platform-native charts managed by Bongo Charts.</p>
          </div>
        </div>
        <AdminDataTable
          rows={charts}
          searchPlaceholder="Search charts..."
          searchFn={(r, q) => r.name.toLowerCase().includes(q) || r.type.toLowerCase().includes(q)}
          columns={[
            { key: "name", label: "Chart Name", render: (r) => <strong>{r.name}</strong> },
            { key: "type", label: "Classification", render: (r) => <span className="adm-badge adm-badge-cobalt">{r.type}</span> },
            { key: "cadence", label: "Update Cadence", render: (r) => r.cadence },
            { key: "status", label: "Status", render: () => <span className="adm-badge adm-badge-success">Active</span> },
          ]}
        />
      </div>
    );
  }

  if (mode === "chart-history") {
    const visibleEditions = historyPeriodFilter
      ? editions.filter((e) => e.period_key === historyPeriodFilter)
      : editions;
    return (
      <div>
        <div className="adm-page-head">
          <div>
            <h1 className="adm-page-title">Chart History</h1>
            <p className="adm-page-sub">Published chart editions and historical reporting periods preserved for longitudinal tracking.</p>
          </div>
        </div>
        <AdminDataTable
          loading={loading}
          rows={visibleEditions.map((e) => ({ ...e, id: e.period_key }))}
          searchPlaceholder="Search editions..."
          searchFn={(r, q) => r.period_key.toLowerCase().includes(q)}
          toolbarExtra={
            <>
              <select
                className="adm-select"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSelectedPeriod("");
                  setHistoryPeriodFilter("");
                }}
              >
                <option value="all_dsp_songs">Flagship Top 50 Songs</option>
                <option value="all_dsp_albums">Flagship Top 50 Albums</option>
                <option value="all_dsp_artists">Flagship Top 25 Artists</option>
                <option value="apple_music_songs">Apple Music Songs</option>
                <option value="spotify_songs">Spotify Songs</option>
                <option value="audiomack_songs">Audiomack Songs</option>
                <option value="youtube_songs">YouTube Songs</option>
                <option value="shazam_songs">Shazam Discovery Songs</option>
              </select>
              <select
                className="adm-select"
                value={periodType}
                onChange={(e) => {
                  setPeriodType(e.target.value as "weekly" | "daily" | "monthly");
                  setSelectedPeriod("");
                  setHistoryPeriodFilter("");
                }}
              >
                <option value="weekly">Weekly</option>
                <option value="daily">Daily</option>
                <option value="monthly">Monthly</option>
              </select>
              <PeriodCalendarPicker
                period={periodType}
                availableDates={editionKeys}
                value={historyPeriodFilter}
                onChange={setHistoryPeriodFilter}
                allowLatestOption
                latestLabel="All editions"
              />
            </>
          }
          columns={[
            { key: "range", label: "Reporting Window", render: (r) => `${r.reporting_start} → ${r.reporting_end}` },
            { key: "pub", label: "Published", render: (r) => r.publication_date },
            { key: "status", label: "Status", render: (r) => <span className={`adm-badge ${r.edition_status === "finalized" ? "adm-badge-success" : "adm-badge-warn"}`}>{r.edition_status}</span> },
          ]}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="adm-page-head">
        <div>
          <h1 className="adm-page-title">Chart Entries</h1>
          <p className="adm-page-sub">Inspect official chart rows, historical peaks, weeks on chart, and underlying positions.</p>
        </div>
      </div>
      <AdminDataTable
        loading={loading}
        rows={entries}
        searchPlaceholder="Search entries..."
        searchFn={(r, q) => r.display_title.toLowerCase().includes(q) || r.display_artist.toLowerCase().includes(q)}
        exportFilename={`bongo-chart-entries-${slug}-${selectedPeriod || "latest"}.csv`}
        toolbarExtra={
          <>
            <select
              className="adm-select"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSelectedPeriod("");
              }}
            >
              <option value="all_dsp_songs">Flagship Top 50 Songs</option>
              <option value="all_dsp_albums">Flagship Top 50 Albums</option>
              <option value="all_dsp_artists">Flagship Top 25 Artists</option>
              <option value="apple_music_songs">Apple Music Songs</option>
              <option value="spotify_songs">Spotify Songs</option>
              <option value="audiomack_songs">Audiomack Songs</option>
              <option value="youtube_songs">YouTube Songs</option>
              <option value="shazam_songs">Shazam Discovery Songs</option>
              <option value="boomplay_songs">Boomplay Songs</option>
              <option value="boomplay_albums">Boomplay Albums</option>
              <option value="boomplay_artists">Boomplay Artists</option>
            </select>
            <select
              className="adm-select"
              value={periodType}
              onChange={(e) => {
                setPeriodType(e.target.value as "weekly" | "daily" | "monthly");
                setSelectedPeriod("");
              }}
            >
              <option value="weekly">Weekly</option>
              <option value="daily">Daily</option>
              <option value="monthly">Monthly</option>
            </select>
            <PeriodCalendarPicker
              period={periodType}
              availableDates={editionKeys}
              value={selectedPeriod}
              onChange={setSelectedPeriod}
            />
          </>
        }
        columns={[
          { key: "rank", label: "Rank", render: (r) => <strong className="adm-mono">#{r.rank}</strong>, sortValue: (r) => r.rank, csvValue: (r) => r.rank },
          { key: "title", label: "Entry", render: (r) => <div><div style={{ fontWeight: 500 }}>{r.display_title}</div><div style={{ fontSize: "11.5px", color: "#6B7280" }}>{r.display_artist}</div></div>, csvValue: (r) => `${r.display_title} — ${r.display_artist}` },
          { key: "lw", label: "Prev", align: "center", render: (r) => r.last_week_rank ? `#${r.last_week_rank}` : "NEW" },
          { key: "peak", label: "Peak", align: "center", render: (r) => `#${r.peak_rank}`, sortValue: (r) => r.peak_rank },
          { key: "woc", label: "WoC", align: "center", render: (r) => r.weeks_on_chart, sortValue: (r) => r.weeks_on_chart },
          { key: "dsps", label: "DSPs", align: "center", render: (r) => r.dsp_count },
        ]}
      />
    </div>
  );
}
