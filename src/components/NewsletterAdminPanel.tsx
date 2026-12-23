"use client";

import React, { useEffect, useState } from "react";

interface Subscriber {
  email: string;
  subscribedAt: string;
}

export function NewsletterAdminPanel() {
  const [loading, setLoading] = useState(true);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [fromEmail, setFromEmail] = useState("");
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [subject, setSubject] = useState("");
  const [introNote, setIntroNote] = useState("");
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function loadSubscribers() {
    setLoading(true);
    try {
      const res = await fetch("/api/newsletter");
      const data = await res.json();
      if (data.ok) {
        setResendConfigured(Boolean(data.resendConfigured));
        setFromEmail(data.fromEmail || "");
        setSubscribers(Array.isArray(data.subscribers) ? data.subscribers : []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubscribers();
  }, []);

  async function handleSendDigest(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/newsletter/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, introNote }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setStatusMsg(`Sent weekly chart digest to ${data.sent} of ${data.total} subscriber(s).`);
      } else {
        setStatusMsg(`Error: ${data.error || "Failed to send newsletter."}`);
      }
    } catch {
      setStatusMsg("Network error while sending newsletter.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="panel" style={{ padding: 24, marginTop: 28 }}>
      <div className="section-header-row" style={{ marginBottom: 14 }}>
        <div>
          <h2 className="section-heading" style={{ fontSize: "1.4rem" }}>
            Mailing List &amp; Resend Newsletter
          </h2>
          <p className="section-sub">
            Subscribers stored in Upstash Redis · Provider:{" "}
            <strong>{resendConfigured ? "Resend Connected" : "RESEND_API_KEY Not Set"}</strong>
            {fromEmail ? ` · Sender: ${fromEmail}` : ""}
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={loadSubscribers} disabled={loading}>
          {loading ? "Refreshing..." : `Refresh (${subscribers.length})`}
        </button>
      </div>

      <form onSubmit={handleSendDigest} style={{ display: "grid", gap: 12, maxWidth: 640 }}>
        <input
          type="text"
          className="editorial-input"
          placeholder="Custom email subject (optional — defaults to Bongo Charts Weekly)"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <textarea
          className="editorial-input"
          rows={3}
          placeholder="Optional intro note above this week's Top 5 Songs & Top 3 Artists..."
          value={introNote}
          onChange={(e) => setIntroNote(e.target.value)}
        />
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="submit"
            className="btn-primary"
            disabled={sending || !resendConfigured || subscribers.length === 0}
          >
            {sending ? "Sending..." : `Send Weekly Chart Digest (${subscribers.length})`}
          </button>
          {!resendConfigured && (
            <span style={{ fontSize: "0.82rem", color: "#b45309", fontWeight: 600 }}>
              Add RESEND_API_KEY in Vercel Environment Variables to enable sending.
            </span>
          )}
        </div>
        {statusMsg && (
          <p style={{ margin: 0, fontSize: "0.86rem", fontWeight: 600, color: "#f1920c" }}>
            {statusMsg}
          </p>
        )}
      </form>

      {subscribers.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: "0.8rem", fontWeight: 700, marginBottom: 6, color: "#4a5568" }}>
            SUBSCRIBERS ({subscribers.length})
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {subscribers.map((s) => (
              <span
                key={s.email}
                style={{
                  fontSize: "0.8rem",
                  padding: "4px 10px",
                  background: "#edf2f9",
                  color: "#000",
                }}
              >
                {s.email}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
