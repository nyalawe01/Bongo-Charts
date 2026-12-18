import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getRedisClient } from "@/lib/redis";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

    return NextResponse.json({
      ok: true,
      message: "You're subscribed! You'll receive Tanzania's latest chart updates.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not process subscription. Please try again." },
      { status: 500 }
    );
  }
}
