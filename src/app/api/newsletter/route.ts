import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendWelcomeEmail(to: string): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false };

  const from = process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Welcome to Bongo Charts — Tanzania's Official Music Charts",
        html: `
          <div style="font-family: Helvetica, Arial, sans-serif; max-width: 580px; margin: 0 auto; color: #000000;">
            <div style="background: #0F42C0; color: #ffffff; padding: 24px 28px;">
              <h1 style="margin: 0; font-size: 26px; letter-spacing: -0.5px;">bongo charts</h1>
              <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">Tanzania Music Charts · Official Rankings</p>
            </div>
            <div style="padding: 28px; background: #ffffff; border: 1px solid #e2e8f0;">
              <h2 style="margin: 0 0 12px; font-size: 20px;">You're on the list!</h2>
              <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 18px;">
                Thank you for subscribing to Bongo Charts. You'll receive Tanzania's latest daily and weekly chart updates, No. 1 debuts, and top Tanzanian artists across Apple Music, YouTube, and All-DSP rankings.
              </p>
              <a href="https://bongocharts.vercel.app" style="display: inline-block; background: #0F42C0; color: #ffffff; text-decoration: none; padding: 12px 22px; font-weight: 700; font-size: 14px; border-radius: 8px;">
                View Latest Tanzania Charts →
              </a>
            </div>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { sent: false, error: errText };
    }
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : "Resend error" };
  }
}

export async function GET() {
  const subscribers = new Map<string, string>();

  try {
    const redis = getRedisClient();
    if (redis) {
      const meta = await redis.hgetall<Record<string, string>>("bongo:newsletter:meta");
      if (meta) {
        for (const [email, ts] of Object.entries(meta)) {
          subscribers.set(email, ts);
        }
      }
      const members = await redis.smembers("bongo:newsletter:subscribers");
      if (Array.isArray(members)) {
        for (const email of members) {
          if (!subscribers.has(email)) subscribers.set(email, "");
        }
      }
    }
  } catch (err) {
    console.error("[newsletter] Redis read warning:", err);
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
    const rows = db
      .prepare(`SELECT email, subscribed_at FROM newsletter_subscribers ORDER BY subscribed_at DESC`)
      .all() as Array<{ email: string; subscribed_at: string }>;
    for (const row of rows) {
      if (!subscribers.has(row.email)) {
        subscribers.set(row.email, row.subscribed_at);
      }
    }
  } catch (err) {
    console.error("[newsletter] SQLite read warning:", err);
  }

  const list = Array.from(subscribers.entries()).map(([email, subscribedAt]) => ({
    email,
    subscribedAt,
  }));

  return NextResponse.json({
    ok: true,
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    fromEmail: process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>",
    count: list.length,
    subscribers: list,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = (body?.email || "").trim().toLowerCase();

    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    // 1. Persist to SQLite
    try {
      const db = getDb();
      db.exec(`
        CREATE TABLE IF NOT EXISTS newsletter_subscribers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE,
          subscribed_at TEXT NOT NULL
        );
      `);
      db.prepare(
        `INSERT OR IGNORE INTO newsletter_subscribers (email, subscribed_at) VALUES (?, ?)`
      ).run(email, now);
    } catch (dbErr) {
      console.error("[newsletter] SQLite write warning:", dbErr);
    }

    // 2. Persist to Upstash Redis if configured (survives serverless cold starts)
    try {
      const redis = getRedisClient();
      if (redis) {
        await redis.sadd("bongo:newsletter:subscribers", email);
        await redis.hset("bongo:newsletter:meta", { [email]: now });
      }
    } catch (redisErr) {
      console.error("[newsletter] Redis write warning:", redisErr);
    }

    // 3. Send welcome email via Resend if configured
    const welcome = await sendWelcomeEmail(email);

    return NextResponse.json({
      ok: true,
      welcomeEmailSent: welcome.sent,
      message: "You're subscribed! You'll receive Tanzania's latest chart updates.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not process subscription. Please try again." },
      { status: 500 }
    );
  }
}
