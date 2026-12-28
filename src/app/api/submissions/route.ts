import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  DSP_KEYS,
  PLATFORM_LABELS,
  SOCIAL_KEYS,
  type DspKey,
  type LinkValidationResult,
  type PlatformKey,
  type SocialKey,
  validateSubmissionLinks,
} from "@/lib/submission-validator";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function badgeText(res: LinkValidationResult | undefined): string {
  if (!res) return "";
  if (res.status === "valid") return `<span style="color:#047857;font-size:12px;">[Verified]</span>`;
  if (res.status === "invalid") {
    return `<span style="color:#b91c1c;font-size:12px;font-weight:bold;">[FLAGGED: ${escapeHtml(res.reason)}]</span>`;
  }
  return `<span style="color:#92400e;font-size:12px;">[Check manually]</span>`;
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
      return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
    }
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (!phone || phone.replace(/\D/g, "").length < 7) {
      return NextResponse.json({ error: "Please enter a valid phone number." }, { status: 400 });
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
    const dspLinks = role === "artist" ? sanitizeLinks(body.dspLinks, DSP_KEYS) : {};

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
        { error: "Please provide at least one social media or DSP streaming profile link." },
        { status: 400 }
      );
    }

    // Validate submitted links (format, domain, and reachability) without auto-linking.
    const validation = await validateSubmissionLinks(
      role,
      socialLinks as Partial<Record<SocialKey, string>>,
      dspLinks as Partial<Record<DspKey, string>>
    );

    const status = validation.flaggedCount > 0 ? "flagged" : "pending";
    const nowIso = new Date().toISOString();

    // Persist submission in SQLite for Admin Dashboard review & approval
    try {
      const db = getDb();
      db.prepare(
        `INSERT INTO profile_submissions (
          role, full_name, email, phone, stage_name,
          social_links_json, dsp_links_json, notes, status,
          validation_json, flagged_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        role,
        fullName,
        email,
        phone,
        stageName,
        JSON.stringify(socialLinks),
        JSON.stringify(dspLinks),
        notes || null,
        status,
        JSON.stringify(validation.results),
        validation.flaggedCount,
        nowIso,
        nowIso
      );
    } catch {
      // Non-fatal on read-only serverless environments
    }

    // Send email directly to charts@bongo-chart.com via Resend when configured
    const apiKey = process.env.RESEND_API_KEY;
    const toEmail =
      process.env.CHARTS_TO_EMAIL ||
      process.env.CONTACT_TO_EMAIL ||
      "charts@bongo-chart.com";
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>";

    let emailSent = false;
    if (apiKey) {
      const roleLabel = role === "artist" ? "Artist" : "Content Creator";
      const renderLinksList = (map: Record<string, string | undefined>) =>
        Object.entries(map)
          .filter(([, v]) => Boolean(v))
          .map(([k, v]) => {
            const vr = validation.results[k];
            const href = vr?.normalizedUrl || String(v);
            const safeHref = /^https?:\/\//i.test(href) ? escapeHtml(href) : "";
            const linkHtml = safeHref
              ? `<a href="${safeHref}" style="color:#0756C9;">${escapeHtml(String(v))}</a>`
              : escapeHtml(String(v));
            return `<li style="margin:4px 0;"><strong>${escapeHtml(PLATFORM_LABELS[k as PlatformKey] || k)}:</strong> ${linkHtml} ${badgeText(vr)}</li>`;
          })
          .join("");

      const socialHtml = renderLinksList(socialLinks);
      const dspHtml = renderLinksList(dspLinks);

      const flaggedBanner =
        validation.flaggedCount > 0
          ? `<div style="margin:12px 0;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;color:#991b1b;font-size:13px;">
               <strong>Action Needed:</strong> ${validation.flaggedCount} submitted ${validation.flaggedCount === 1 ? "link looks" : "links look"} invalid or unreachable. Please review in the Admin Dashboard, contact the submitter, or locate the correct link manually before approving.
             </div>`
          : "";

      const subjectPrefix =
        validation.flaggedCount > 0
          ? `[FLAGGED · ${roleLabel} Submission]`
          : `[Bongo Charts ${roleLabel} Submission]`;

      try {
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
            subject: `${subjectPrefix} ${stageName}`,
            html: `
              <div style="font-family: Helvetica, Arial, sans-serif; max-width: 640px; color: #111111;">
                <h2 style="margin: 0 0 12px;">New ${escapeHtml(roleLabel)} Profile Submission</h2>
                ${flaggedBanner}
                <p style="margin: 4px 0;"><strong>Role:</strong> ${escapeHtml(roleLabel)}</p>
                <p style="margin: 4px 0;"><strong>${role === "artist" ? "Artist / Stage Name" : "Creator Name"}:</strong> ${escapeHtml(stageName)}</p>
                <p style="margin: 4px 0;"><strong>Full Name:</strong> ${escapeHtml(fullName)}</p>
                <p style="margin: 4px 0;"><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}" style="color:#0756C9;">${escapeHtml(email)}</a></p>
                <p style="margin: 4px 0;"><strong>Phone:</strong> ${escapeHtml(phone)}</p>
                <p style="margin: 4px 0;"><strong>Status:</strong> ${status === "flagged" ? "Flagged (needs review)" : "Pending approval"}</p>
                ${socialHtml ? `<h3 style="margin: 16px 0 6px;">Social Media Links</h3><ul style="margin: 0; padding-left: 18px;">${socialHtml}</ul>` : ""}
                ${role === "artist" && dspHtml ? `<h3 style="margin: 16px 0 6px;">DSP / Streaming Links</h3><ul style="margin: 0; padding-left: 18px;">${dspHtml}</ul>` : ""}
                ${notes ? `<hr style="margin: 16px 0; border: none; border-top: 1px solid #e5e7eb;" /><p style="white-space: pre-wrap; line-height: 1.6;"><strong>Notes:</strong><br/>${escapeHtml(notes)}</p>` : ""}
                <hr style="margin: 18px 0; border: none; border-top: 1px solid #e5e7eb;" />
                <p style="margin: 0; font-size: 13px;">
                  Review, edit links, approve, and connect this profile in the
                  <a href="https://www.bongo-chart.com/admin" style="color:#0756C9;font-weight:bold;">Bongo Charts Admin Dashboard</a>.
                </p>
              </div>
            `,
          }),
        });
        emailSent = res.ok;
      } catch {
        emailSent = false;
      }
    }

    const baseMessage =
      role === "artist"
        ? "Thank you! Your artist profile has been received and sent to our team for review before adding you to our tracking roster."
        : "Thank you! Your creator profile has been received and sent to our team for review before adding you to our tracking roster.";

    return NextResponse.json({
      ok: true,
      emailSent,
      status,
      flaggedCount: validation.flaggedCount,
      message:
        validation.flaggedCount > 0
          ? `${baseMessage} Note: ${validation.flaggedCount} submitted ${validation.flaggedCount === 1 ? "link" : "links"} could not be verified automatically — our team will review and reach out if needed.`
          : baseMessage,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "Unable to submit your profile right now. Please email charts@bongo-chart.com directly.",
      },
      { status: 500 }
    );
  }
}
