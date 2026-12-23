import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const DIMENSIONS = {
  "1:1": { width: 1080, height: 1080 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
  og: { width: 1200, height: 630 },
} as const;

type FormatKey = keyof typeof DIMENSIONS;

function sanitizeText(value: string | null, maxLen: number, fallback = ""): string {
  if (!value) return fallback;
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function sanitizeArtworkUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) {
    return `https://www.bongo-chart.com${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("172.") ||
      host.endsWith(".local")
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function getInitials(text: string): string {
  return (
    text
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || "")
      .join("") || "BC"
  );
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const rawFormat = searchParams.get("format") || "1:1";
  const format: FormatKey = rawFormat in DIMENSIONS ? (rawFormat as FormatKey) : "1:1";
  const { width, height } = DIMENSIONS[format];

  const type = sanitizeText(searchParams.get("type"), 20, "song");
  const title = sanitizeText(searchParams.get("title"), 100, "Bongo Charts");
  const artist = sanitizeText(searchParams.get("artist"), 100, "");
  const artwork = sanitizeArtworkUrl(searchParams.get("artwork"));
  const rank = sanitizeText(searchParams.get("rank"), 8, "");
  const prev = sanitizeText(searchParams.get("prev"), 8, "");
  const peak = sanitizeText(searchParams.get("peak"), 8, "");
  const weeks = sanitizeText(searchParams.get("weeks"), 8, "");
  const unit = sanitizeText(searchParams.get("unit"), 16, "Weeks");
  const chartName = sanitizeText(searchParams.get("chart"), 90, "Official Bongo Charts");
  const platform = sanitizeText(searchParams.get("platform"), 50, "Tanzania");
  const period = sanitizeText(searchParams.get("period"), 70, "Official Chart");
  const metric = sanitizeText(searchParams.get("metric"), 50, "");
  const badge = sanitizeText(
    searchParams.get("badge"),
    55,
    rank ? `RANK #${rank}` : "OFFICIAL CHART"
  );
  const headline = sanitizeText(searchParams.get("headline"), 100, chartName);
  const highlightsRaw = sanitizeText(searchParams.get("highlights"), 260, "");
  const highlights = highlightsRaw
    ? highlightsRaw
        .split(" | ")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const isOg = format === "og";
  const isStory = format === "9:16";
  const isPortrait = format === "4:5";

  const artworkSize = isOg ? 340 : isStory ? 620 : isPortrait ? 520 : 420;
  const padX = isOg ? 56 : 72;
  const padY = isOg ? 44 : isStory ? 96 : 64;

  const stats: Array<{ label: string; value: string }> = [];
  if (rank) stats.push({ label: "RANK", value: `#${rank}` });
  if (prev) stats.push({ label: "LAST WK", value: `#${prev}` });
  if (peak) stats.push({ label: "PEAK", value: `#${peak}` });
  if (weeks) stats.push({ label: unit.toUpperCase(), value: weeks });
  if (metric && stats.length < 4) stats.push({ label: "METRIC", value: metric });

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(155deg, #000000 0%, #141414 55%, #000000 100%)",
          color: "#FFFFFF",
          padding: `${padY}px ${padX}px`,
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {/* Top Accent Strip */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 12,
            background: "#f1920c",
            display: "flex",
          }}
        />

        {/* Header: Brand + Achievement Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                fontSize: isOg ? 26 : 32,
                fontWeight: 900,
                letterSpacing: "0.06em",
              }}
            >
              <span style={{ color: "#f1920c" }}>BONGO</span>
              <span>CHARTS</span>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: isOg ? 16 : 20,
                color: "rgba(255,255,255,0.75)",
                marginTop: 4,
              }}
            >
              {`${platform} · ${period}`}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              background: "#f1920c",
              color: "#000000",
              padding: isOg ? "10px 20px" : "12px 26px",
              fontSize: isOg ? 18 : 22,
              fontWeight: 900,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {badge}
          </div>
        </div>

        {/* Main Content Area */}
        {isOg ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 44,
              width: "100%",
              flex: 1,
              marginTop: 20,
              marginBottom: 20,
            }}
          >
            {/* Artwork */}
            <div
              style={{
                width: artworkSize,
                height: artworkSize,
                flexShrink: 0,
                background: "#16047D",
                border: "4px solid rgba(241, 146, 12, 0.7)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {artwork ? (
                <img
                  src={artwork}
                  alt={title}
                  width={artworkSize}
                  height={artworkSize}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ display: "flex", fontSize: 110, fontWeight: 900, color: "#f1920c" }}>
                  {getInitials(title)}
                </div>
              )}
              {rank && (
                <div
                  style={{
                    display: "flex",
                    position: "absolute",
                    top: 0,
                    left: 0,
                    background: "#f1920c",
                    color: "#000000",
                    padding: "8px 18px",
                    fontSize: 36,
                    fontWeight: 900,
                  }}
                >
                  {`#${rank}`}
                </div>
              )}
            </div>

            {/* Text & Stats */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                justifyContent: "center",
                gap: 14,
              }}
            >
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                  color: "#f1920c",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                {headline}
              </div>
              <div
                style={{
                  fontSize: title.length > 26 ? 42 : 54,
                  fontWeight: 900,
                  lineHeight: 1.08,
                  color: "#FFFFFF",
                }}
              >
                {title}
              </div>
              {artist && type !== "artist" && (
                <div
                  style={{
                    fontSize: 28,
                    fontWeight: 600,
                    color: "rgba(255,255,255,0.86)",
                  }}
                >
                  {artist}
                </div>
              )}

              {type === "chart" && highlights.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                  {highlights.map((h, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: 21,
                        fontWeight: 700,
                        color: "rgba(255,255,255,0.92)",
                        background: "rgba(255,255,255,0.1)",
                        padding: "8px 14px",
                      }}
                    >
                      {h}
                    </div>
                  ))}
                </div>
              )}

              {stats.length > 0 && (
                <div style={{ display: "flex", gap: 18, marginTop: 10 }}>
                  {stats.map((s) => (
                    <div
                      key={s.label}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        background: "rgba(255,255,255,0.12)",
                        padding: "10px 18px",
                        minWidth: 110,
                      }}
                    >
                      <span style={{ fontSize: 13, color: "rgba(255,255,255,0.72)", fontWeight: 700 }}>
                        {s.label}
                      </span>
                      <span style={{ fontSize: 26, fontWeight: 900, color: "#f1920c", marginTop: 2 }}>
                        {s.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              flex: 1,
              width: "100%",
              gap: isStory ? 36 : 24,
              marginTop: 20,
              marginBottom: 20,
            }}
          >
            {/* Square Artwork */}
            <div
              style={{
                width: artworkSize,
                height: artworkSize,
                background: "#16047D",
                border: "5px solid rgba(241, 146, 12, 0.75)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                position: "relative",
                overflow: "hidden",
              }}
            >
              {artwork ? (
                <img
                  src={artwork}
                  alt={title}
                  width={artworkSize}
                  height={artworkSize}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <div style={{ display: "flex", fontSize: 150, fontWeight: 900, color: "#f1920c" }}>
                  {getInitials(title)}
                </div>
              )}
              {rank && (
                <div
                  style={{
                    display: "flex",
                    position: "absolute",
                    top: 0,
                    left: 0,
                    background: "#f1920c",
                    color: "#000000",
                    padding: "12px 24px",
                    fontSize: isStory ? 54 : 46,
                    fontWeight: 900,
                  }}
                >
                  {`#${rank}`}
                </div>
              )}
            </div>

            {/* Title + Artist + Achievement Headline */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                width: "100%",
                gap: 10,
              }}
            >
              <div
                style={{
                  fontSize: isStory ? 30 : 24,
                  fontWeight: 800,
                  color: "#f1920c",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                {headline}
              </div>
              <div
                style={{
                  fontSize: title.length > 26 ? (isStory ? 52 : 44) : isStory ? 68 : 56,
                  fontWeight: 900,
                  lineHeight: 1.06,
                  color: "#FFFFFF",
                }}
              >
                {title}
              </div>
              {artist && type !== "artist" && (
                <div
                  style={{
                    fontSize: isStory ? 36 : 30,
                    fontWeight: 600,
                    color: "rgba(255,255,255,0.86)",
                  }}
                >
                  {artist}
                </div>
              )}
            </div>

            {type === "chart" && highlights.length > 0 && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  width: "100%",
                  maxWidth: 860,
                }}
              >
                {highlights.map((h, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: isStory ? 28 : 24,
                      fontWeight: 700,
                      color: "#FFFFFF",
                      background: "rgba(255,255,255,0.12)",
                      padding: "14px 22px",
                    }}
                  >
                    {h}
                  </div>
                ))}
              </div>
            )}

            {/* Stats Row */}
            {stats.length > 0 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: 20,
                  width: "100%",
                }}
              >
                {stats.map((s) => (
                  <div
                    key={s.label}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      background: "rgba(255,255,255,0.12)",
                      padding: isStory ? "16px 28px" : "12px 24px",
                      minWidth: 150,
                    }}
                  >
                    <span
                      style={{
                        fontSize: isStory ? 18 : 15,
                        color: "rgba(255,255,255,0.75)",
                        fontWeight: 700,
                      }}
                    >
                      {s.label}
                    </span>
                    <span
                      style={{
                        fontSize: isStory ? 38 : 32,
                        fontWeight: 900,
                        color: "#f1920c",
                        marginTop: 4,
                      }}
                    >
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            borderTop: "2px solid rgba(255,255,255,0.2)",
            paddingTop: isOg ? 16 : 22,
            fontSize: isOg ? 18 : 22,
            color: "rgba(255,255,255,0.85)",
            fontWeight: 700,
          }}
        >
          <span>TANZANIA&apos;S OFFICIAL MUSIC CHARTS</span>
          <span style={{ color: "#f1920c" }}>bongo-chart.com</span>
        </div>
      </div>
    ),
    {
      width,
      height,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );

  return image;
}
