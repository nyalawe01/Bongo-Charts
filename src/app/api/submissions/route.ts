import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SOCIAL_KEYS = ["instagram", "tiktok", "youtube", "x", "facebook"] as const;
const DSP_KEYS = [
  "spotify",
  "apple_music",
  "audiomack",
  "boomplay",
  "shazam",
  "deezer",
] as const;

type SocialKey = (typeof SOCIAL_KEYS)[number];
type DspKey = (typeof DSP_KEYS)[number];

const LABELS: Record<SocialKey | DspKey, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  x: "X (Twitter)",
  facebook: "Facebook",
  spotify: "Spotify",
  apple_music: "Apple Music",
  audiomack: "Audiomack",
  boomplay: "Boomplay",
  shazam: "Shazam",
  deezer: "Deezer",
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sanitizeLinks<K extends string>(
  raw: unknown,
  allowedKeys: readonly K[]
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (!raw || typeof raw !== "object") return out;
  const obj = raw as Record<string, unknown>;
  for (const key of allowedKeys) {
    const val = String(obj[key] ?? "").trim();
    if (!val) continue;
    out[key] = val.slice(0, 300);
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      role?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      stageName?: string;
      socialLinks?: Record<string, unknown>;
      dspLinks?: Record<string, unknown>;
      notes?: string;
    };

    const role = body.role === "creator" ? "creator" : body.role === "artist" ? "artist" : null;
    const fullName = String(body.fullName ?? "").trim();
    const email = String(body.email ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const stageName = String(body.stageName ?? "").trim();
    const notes = String(body.notes ?? "").trim().slice(0, 1500);

    if (!role) {
      return NextResponse.json(
        { error: "Please select whether you are an Artist or Content Creator." },
        { status: 400 }
      );
    }
    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (!phone || phone.replace(/\D/g, "").length < 7) {
      return NextResponse.json(
        { error: "Please enter a valid phone number." },
        { status: 400 }
      );
    }
    if (!stageName || stageName.length < 2) {
      return NextResponse.json(
        {
          error:
            role === "artist"
              ? "Please enter your artist / stage name."
              : "Please enter your creator name.",
        },
        { status: 400 }
      );
    }

    const socialLinks = sanitizeLinks(body.socialLinks, SOCIAL_KEYS);
    // Strict separation: content creators only store social media links (no DSPs).
    const dspLinks =
      role === "artist" ? sanitizeLinks(body.dspLinks, DSP_KEYS) : {};

    const socialCount = Object.keys(socialLinks).length;
    const dspCount = Object.keys(dspLinks).length;

    if (role === "creator" && socialCount === 0) {
      return NextResponse.json(
        { error: "Please provide at least one social media profile link or handle." },
        { status: 400 }
      );
    }
    if (role === "artist" && socialCount === 0 && dspCount === 0) {
      return NextResponse.json(
        {
          error:
            "Please provide at least one social media or DSP streaming profile link.",
        },
        { status: 400 }
      );
    }

    // Store submission in SQLite
    try {
      const db = getDb();
      db.exec(`
        CREATE TABLE IF NOT EXISTS profile_submissions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          role TEXT NOT NULL CHECK (role IN ('artist', 'creator')),
          full_name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT NOT NULL,
          stage_name TEXT NOT NULL,
          social_links_json TEXT NOT NULL DEFAULT '{}',
          dsp_links_json TEXT NOT NULL DEFAULT '{}',
          notes TEXT,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at TEXT NOT NULL
        );
      `);
      db.prepare(
        `INSERT INTO profile_submissions (
          role, full_name, email, phone, stage_name,
          social_links_json, dsp_links_json, notes, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
      ).run(
        role,
        fullName,
        email,
        phone,
        stageName,
        JSON.stringify(socialLinks),
        JSON.stringify(dspLinks),
        notes || null,
        new Date().toISOString()
      );
    } catch {
      // Non-fatal on read-only serverless environments
    }

    // Notify info@bongo-chart.com via Resend when configured
    const apiKey = process.env.RESEND_API_KEY;
    const toEmail = process.env.CONTACT_TO_EMAIL || "info@bongo-chart.com";
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>";

    let emailSent = false;
    if (apiKey) {
      const roleLabel = role === "artist" ? "Artist" : "Content Creator";
      const renderLinksList = (map: Record<string, string | undefined>) =>
        Object.entries(map)
          .filter(([, v]) => Boolean(v))
          .map(
            ([k, v]) =>
              `<li><strong>${escapeHtml(LABELS[k as SocialKey | DspKey] || k)}:</strong> ${escapeHtml(String(v))}</li>`
          )
          .join("");

      const socialHtml = renderLinksList(socialLinks);
      const dspHtml = renderLinksList(dspLinks);

      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          reply_to: email,
          subject: `[Bongo Charts ${roleLabel} Submission] ${stageName}`,
          html: `
            <div style="font-family: Helvetica, Arial, sans-serif; max-width: 640px; color: #111111;">
              <h2 style="margin: 0 0 12px;">New ${escapeHtml(roleLabel)} Profile Submission</h2>
              <p style="margin: 4px 0;"><strong>Role:</strong> ${escapeHtml(roleLabel)}</p>
              <p style="margin: 4px 0;"><strong>${role === "artist" ? "Artist / Stage Name" : "Creator Name"}:</strong> ${escapeHtml(stageName)}</p>
              <p style="margin: 4px 0;"><strong>Full Name:</strong> ${escapeHtml(fullName)}</p>
              <p style="margin: 4px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
              <p style="margin: 4px 0;"><strong>Phone:</strong> ${escapeHtml(phone)}</p>
              ${socialHtml ? `<h3 style="margin: 16px 0 6px;">Social Media Links</h3><ul style="margin: 0; padding-left: 18px;">${socialHtml}</ul>` : ""}
              ${role === "artist" && dspHtml ? `<h3 style="margin: 16px 0 6px;">DSP / Streaming Links</h3><ul style="margin: 0; padding-left: 18px;">${dspHtml}</ul>` : ""}
              ${notes ? `<hr style="margin: 16px 0; border: none; border-top: 1px solid #e5e7eb;" /><p style="white-space: pre-wrap; line-height: 1.6;"><strong>Notes:</strong><br/>${escapeHtml(notes)}</p>` : ""}
            </div>
          `,
        }),
      });
      emailSent = res.ok;
    }

    return NextResponse.json({
      ok: true,
      emailSent,
      message:
        role === "artist"
          ? "Thank you! Your artist profile has been submitted for verification and tracking."
          : "Thank you! Your creator profile has been submitted for verification and tracking.",
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Unable to submit your profile right now. Please email info@bongo-chart.com directly.",
      },
      { status: 500 }
    );
  }
}
