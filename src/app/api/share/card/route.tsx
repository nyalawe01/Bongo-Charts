import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

const DIMENSIONS = {
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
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

  const rawFormat = searchParams.get("format") || "4:5";
  const format: FormatKey = rawFormat in DIMENSIONS ? (rawFormat as FormatKey) : "4:5";
  const { width, height } = DIMENSIONS[format];

  const title = sanitizeText(searchParams.get("title"), 90, "Bongo Charts");
  const artist = sanitizeText(searchParams.get("artist"), 90, "");
  const artwork = sanitizeArtworkUrl(searchParams.get("artwork"));
  const rank = sanitizeText(searchParams.get("rank"), 8, "");
  const prev = sanitizeText(searchParams.get("prev"), 8, "");
  const peak = sanitizeText(searchParams.get("peak"), 8, "");
  const weeks = sanitizeText(searchParams.get("weeks"), 8, "");
  const unit = sanitizeText(searchParams.get("unit"), 16, "Weeks");
  const chartName = sanitizeText(searchParams.get("chart"), 80, "Official Bongo Charts");
  const period = sanitizeText(searchParams.get("period"), 60, "Official Chart");
  const metric = sanitizeText(searchParams.get("metric"), 50, "");
  const badge = sanitizeText(
    searchParams.get("badge"),
    45,
    rank ? `NO. ${rank} ON THE CHART` : "OFFICIAL CHART"
  );

  const isOg = format === "og";
  const isStory = format === "9:16";
  const isSquare = format === "1:1";

  const stats: Array<{ label: string; value: string }> = [];
  if (rank) stats.push({ label: "RANK", value: `#${rank}` });
  if (prev) stats.push({ label: "LAST WK", value: prev === "—" ? "NEW" : `#${prev}` });
  if (peak) stats.push({ label: "PEAK", value: `#${peak}` });
  if (weeks) stats.push({ label: unit.toUpperCase(), value: weeks });
  if (metric && stats.length < 4) stats.push({ label: "STREAMS", value: metric });

  const padX = isOg ? 56 : 72;
  const padY = isOg ? 44 : isStory ? 96 : isSquare ? 52 : 64;
  const artSize = isOg ? 360 : isStory ? 660 : isSquare ? 420 : 540;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#000000",
          color: "#FFFFFF",
          padding: `${padY}px ${padX}px`,
          fontFamily: "sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Ambient blurred artwork backdrop */}
        {artwork ? (
          <img
            src={artwork}
            alt=""
            style={{
              position: "absolute",
              top: "-10%",
              left: "-10%",
              width: "120%",
              height: "120%",
              objectFit: "cover",
              opacity: 0.22,
              filter: "blur(42px)",
            }}
          />
        ) : null}

        {/* Editorial dark vignette + signature #F1920C top-right ambient glow */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 88% 12%, rgba(241, 146, 12, 0.28) 0%, rgba(0, 0, 0, 0.84) 55%, rgba(0, 0, 0, 0.96) 100%)",
          }}
        />

        {/* Top signature accent bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: "10px",
            background: "#F1920C",
          }}
        />

        {/* 1. TOP MASTHEAD */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            position: "relative",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "10px",
                height: "44px",
                backgroundColor: "#F1920C",
              }}
            />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: isOg ? "28px" : "34px",
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                  color: "#FFFFFF",
                  lineHeight: 1,
                }}
              >
                BONGO CHARTS
              </span>
              <span
                style={{
                  fontSize: "14px",
                  fontWeight: 700,
                  letterSpacing: "0.22em",
                  color: "#F1920C",
                  marginTop: "6px",
                }}
              >
                TANZANIA&apos;S OFFICIAL CHARTS
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 20px",
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,0.22)",
              backgroundColor: "rgba(0,0,0,0.55)",
              fontSize: "16px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#FFFFFF",
              textTransform: "uppercase",
            }}
          >
            {period}
          </div>
        </div>

        {/* 2. HERO CENTERPIECE */}
        {isOg ? (
          <div
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: "48px",
              position: "relative",
              flex: 1,
              marginTop: "20px",
              marginBottom: "20px",
            }}
          >
            <div
              style={{
                width: `${artSize}px`,
                height: `${artSize}px`,
                borderRadius: "20px",
                overflow: "hidden",
                border: "2px solid rgba(255,255,255,0.16)",
                boxShadow: "0 24px 60px rgba(0,0,0,0.85)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#141414",
                flexShrink: 0,
              }}
            >
              {artwork ? (
                <img
                  src={artwork}
                  alt={title}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <span style={{ fontSize: "96px", fontWeight: 900, color: "#F1920C" }}>
                  {getInitials(title)}
                </span>
              )}
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                flex: 1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignSelf: "flex-start",
                  padding: "8px 18px",
                  borderRadius: "999px",
                  backgroundColor: "#F1920C",
                  color: "#000000",
                  fontSize: "16px",
                  fontWeight: 900,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  marginBottom: "18px",
                }}
              >
                {badge}
              </div>

              <div
                style={{
                  fontSize: "52px",
                  fontWeight: 900,
                  lineHeight: 1.05,
                  letterSpacing: "-0.02em",
                  color: "#FFFFFF",
                }}
              >
                {title}
              </div>

              {artist ? (
                <div
                  style={{
                    fontSize: "28px",
                    fontWeight: 600,
                    color: "rgba(255,255,255,0.78)",
                    marginTop: "10px",
                  }}
                >
                  {artist}
                </div>
              ) : null}

              <div
                style={{
                  fontSize: "18px",
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  color: "#F1920C",
                  textTransform: "uppercase",
                  marginTop: "18px",
                }}
              >
                {chartName}
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              flex: 1,
              gap: isSquare ? "22px" : "30px",
            }}
          >
            {/* Cover Art + Floating Rank Stamp */}
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div
                style={{
                  width: `${artSize}px`,
                  height: `${artSize}px`,
                  borderRadius: "24px",
                  overflow: "hidden",
                  border: "2px solid rgba(255,255,255,0.18)",
                  boxShadow: "0 32px 80px rgba(0,0,0,0.9)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "#141414",
                }}
              >
                {artwork ? (
                  <img
                    src={artwork}
                    alt={title}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <span style={{ fontSize: "120px", fontWeight: 900, color: "#F1920C" }}>
                    {getInitials(title)}
                  </span>
                )}
              </div>

              {rank ? (
                <div
                  style={{
                    position: "absolute",
                    bottom: "-24px",
                    right: "-24px",
                    backgroundColor: "#F1920C",
                    color: "#000000",
                    padding: "14px 28px",
                    borderRadius: "18px",
                    border: "4px solid #000000",
                    display: "flex",
                    alignItems: "baseline",
                    gap: "4px",
                    boxShadow: "0 14px 36px rgba(0,0,0,0.7)",
                  }}
                >
                  <span style={{ fontSize: "28px", fontWeight: 900 }}>#</span>
                  <span
                    style={{
                      fontSize: isSquare ? "54px" : "64px",
                      fontWeight: 900,
                      lineHeight: 0.95,
                      letterSpacing: "-0.03em",
                    }}
                  >
                    {rank}
                  </span>
                </div>
              ) : null}
            </div>

            {/* Badge + Title + Artist + Chart Name */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                textAlign: "center",
                width: "100%",
                marginTop: rank ? "14px" : "0px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: "8px 22px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(241, 146, 12, 0.16)",
                  border: "1px solid rgba(241, 146, 12, 0.55)",
                  color: "#F1920C",
                  fontSize: "17px",
                  fontWeight: 800,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  marginBottom: "16px",
                }}
              >
                {badge}
              </div>

              <div
                style={{
                  fontSize: isSquare ? "48px" : "58px",
                  fontWeight: 900,
                  lineHeight: 1.06,
                  letterSpacing: "-0.025em",
                  color: "#FFFFFF",
                  maxWidth: "920px",
                }}
              >
                {title}
              </div>

              {artist ? (
                <div
                  style={{
                    fontSize: isSquare ? "26px" : "30px",
                    fontWeight: 600,
                    color: "rgba(255,255,255,0.78)",
                    marginTop: "10px",
                    maxWidth: "880px",
                  }}
                >
                  {artist}
                </div>
              ) : null}

              <div
                style={{
                  fontSize: "19px",
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  color: "#F1920C",
                  textTransform: "uppercase",
                  marginTop: "14px",
                }}
              >
                {chartName}
              </div>
            </div>
          </div>
        )}

        {/* 3. EDITORIAL STAT STRIP + FOOTER */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: isOg ? "16px" : "24px",
            position: "relative",
            width: "100%",
          }}
        >
          {stats.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                borderTop: "1px solid rgba(255,255,255,0.18)",
                borderBottom: "1px solid rgba(255,255,255,0.18)",
                padding: isOg ? "16px 8px" : "24px 12px",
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
                    flex: 1,
                  }}
                >
                  <span
                    style={{
                      fontSize: "14px",
                      fontWeight: 700,
                      letterSpacing: "0.16em",
                      color: "rgba(255,255,255,0.55)",
                      textTransform: "uppercase",
                    }}
                  >
                    {s.label}
                  </span>
                  <span
                    style={{
                      fontSize: isOg ? "30px" : "38px",
                      fontWeight: 900,
                      color: s.label === "RANK" ? "#F1920C" : "#FFFFFF",
                      marginTop: "4px",
                      lineHeight: 1,
                    }}
                  >
                    {s.value}
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              width: "100%",
            }}
          >
            <span
              style={{
                fontSize: "18px",
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: "#FFFFFF",
              }}
            >
              bongo-chart.com
            </span>
            <span
              style={{
                fontSize: "15px",
                fontWeight: 700,
                letterSpacing: "0.14em",
                color: "rgba(255,255,255,0.55)",
                textTransform: "uppercase",
              }}
            >
              VERIFIED TANZANIAN MUSIC RANKINGS
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
    }
  );

  image.headers.set(
    "Cache-Control",
    "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800"
  );
  return image;
}
