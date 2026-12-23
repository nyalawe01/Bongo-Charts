import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      email?: string;
      phone?: string;
      message?: string;
    };

    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your name." },
        { status: 400 }
      );
    }
    if (!email || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }
    if (!message || message.length < 5) {
      return NextResponse.json(
        { error: "Please enter a message." },
        { status: 400 }
      );
    }

    // Store submission in SQLite
    try {
      const db = getDb();
      db.exec(`
        CREATE TABLE IF NOT EXISTS contact_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          phone TEXT,
          message TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `);
      db.prepare(
        "INSERT INTO contact_messages (name, email, phone, message, created_at) VALUES (?, ?, ?, ?, ?)"
      ).run(name, email, phone || null, message, new Date().toISOString());
    } catch {
      // Non-fatal on read-only serverless environments
    }

    // Send email to info@bongo-chart.com via Resend when configured
    const apiKey = process.env.RESEND_API_KEY;
    const toEmail = process.env.CONTACT_TO_EMAIL || "info@bongo-chart.com";
    const fromEmail =
      process.env.RESEND_FROM_EMAIL || "Bongo Charts <onboarding@resend.dev>";

    let emailSent = false;
    if (apiKey) {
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
          subject: `[Bongo Charts Contact] Message from ${name}`,
          html: `
            <div style="font-family: Helvetica, Arial, sans-serif; max-width: 600px; color: #111111;">
              <h2 style="margin: 0 0 12px;">New Contact Form Message</h2>
              <p style="margin: 4px 0;"><strong>Name:</strong> ${escapeHtml(name)}</p>
              <p style="margin: 4px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
              ${phone ? `<p style="margin: 4px 0;"><strong>Phone:</strong> ${escapeHtml(phone)}</p>` : ""}
              <hr style="margin: 16px 0; border: none; border-top: 1px solid #e5e7eb;" />
              <p style="white-space: pre-wrap; line-height: 1.6;">${escapeHtml(message)}</p>
            </div>
          `,
        }),
      });
      emailSent = res.ok;
    }

    return NextResponse.json({
      ok: true,
      emailSent,
      message: "Thank you! Your message has been sent to our team.",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to send message right now. Please email info@bongo-chart.com directly." },
      { status: 500 }
    );
  }
}
