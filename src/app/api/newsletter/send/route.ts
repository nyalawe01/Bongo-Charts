import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";
import { getChartPageData } from "@/lib/queries";

export async function POST(request: Request) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "RESEND_API_KEY is not configured in environment variables." },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      subject?: string;
      introNote?: string;
    };

    // Gather subscribers from Redis + SQLite
    const emailSet = new Set<string>();
    try {
      const redis = getRedisClient();
      if (redis) {
        const members = await redis.smembers("bongo:newsletter:subscribers");
        if (Array.isArray(members)) {
          members.forEach((m) => emailSet.add(String(m)));
        }
      }
    } catch {
      // Ignore Redis read errors
    }

    try {
      const db = getDb();
      db.exec(`
        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE,
          subscribed_at TEXT NOT NULL
        );
      `);
      const rows = db.prepare(`SELECT email FROM newsletter_subscribers`).all() as Array<{
        email: string;
      }>;
      rows.forEach((r) => emailSet.add(r.email));
    } catch {
      // Ignore SQLite read errors
    }

    const recipients = Array.from(emailSet);
    if (recipients.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No subscribers found yet." },
        { status: 400 }
      );
    }

    // Pull latest Bongo Top 50 Songs (Top 5) & Top 25 Artists (Top 3)
    const songsData = getChartPageData({
      chartSlug: "all_dsp_songs",
      periodType: "weekly",
      scope: "tanzanian",
    });
    const artistsData = getChartPageData({
      chartSlug: "all_dsp_artists",
      periodType: "weekly",
      scope: "tanzanian",
    });

    const topSongs = songsData.entries.slice(0, 5);
    const topArtists = artistsData.entries.slice(0, 3);
    const editionDate = songsData.edition.publication_date;

    const subject =
      body.subject?.trim() ||
      `Bongo Charts Weekly — Tanzania Top 50 Songs (${editionDate})`;
    const introNote =
      body.introNote?.trim() ||
      "Here are the leading Tanzanian songs and artists shaping this week's official Bongo Charts.";

    const songsHtml = topSongs
      .map(
        (s) => `
          <tr>
            <td style="padding: 10px 8px; border-bottom: 1px solid #e2e8f0; font-weight: 800; font-size: 18px; width: 36px;">#${s.rank}</td>
            <td style="padding: 10px 8px; border-bottom: 1px solid #e2e8f0;">
              <div style="font-weight: 700; font-size: 15px; color: #000;">${s.display_title}</div>
              <div style="font-size: 13px; color: #4a5568;">${s.display_artist}</div>
            </td>
          </tr>
        `
      )
      .join("");

    const artistsHtml = topArtists
      .map(
        (a) =>
          `<li style="margin-bottom: 6px; font-size: 14px;"><strong>#${a.rank} ${a.display_title}</strong></li>`
      )
      .join("");

    const html = `
      <div style="font-family: Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #000000;">
        <div style="background: #0F42C0; color: #ffffff; padding: 24px 28px;">
          <h1 style="margin: 0; font-size: 26px; letter-spacing: -0.5px;">bongo charts</h1>
          <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">Weekly Tanzania Music Charts · ${editionDate}</p>
        </div>
        <div style="padding: 28px; background: #ffffff; border: 1px solid #e2e8f0;">
          <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 20px;">${introNote}</p>
          <div style="background: #0F42C0; color: #fff; padding: 10px 14px; font-weight: 700; font-size: 14px; text-transform: uppercase;">
            Bongo Top 50 Songs — Top 5
          </div>
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
            ${songsHtml}
          </table>
          <div style="background: #0F42C0; color: #fff; padding: 10px 14px; font-weight: 700; font-size: 14px; text-transform: uppercase;">
            Bongo Top 25 Artists — Top 3
          </div>
          <ul style="padding-left: 18px; margin: 12px 0 24px;">
            ${artistsHtml}
          </ul>
          <a href="https://bongocharts.vercel.app/charts/all-dsp/songs?period=weekly" style="display: inline-block; background: #0F42C0; color: #ffffff; text-decoration: none; padding: 12px 22px; font-weight: 700; font-size: 14px; border-radius: 8px;">
            Explore Full Weekly Charts →
          </a>
        </div>
      </div>
    `;

    const from = process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>";

    let sent = 0;
    const errors: string[] = [];

    for (const to of recipients) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, to: [to], subject, html }),
      });
      if (res.ok) {
        sent += 1;
      } else {
        errors.push(`${to}: ${await res.text()}`);
      }
    }

    return NextResponse.json({
      ok: sent > 0,
      sent,
      total: recipients.length,
      errors: errors.slice(0, 5),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to send newsletter" },
      { status: 500 }
    );
  }
}
