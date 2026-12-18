"use client";

import React, { useState } from "react";

export function MailingListForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        setStatus("success");
        setMessage(data.message || "Subscribed to Bongo Charts updates.");
        setEmail("");
      } else {
        setStatus("error");
        setMessage(data.error || "Please enter a valid email address.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <div className="mailing-list-box">
      <div className="footer-heading">Mailing List</div>
      <p className="mailing-list-desc">
        Get Tanzania&apos;s official daily and weekly music chart updates delivered to your inbox.
      </p>
      <form onSubmit={handleSubmit} className="mailing-list-form" noValidate>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Enter your email address"
          aria-label="Email address for Bongo Charts mailing list"
          className="mailing-input"
          required
          disabled={status === "loading"}
        />
        <button
          type="submit"
          className="btn-primary mailing-submit-btn"
          disabled={status === "loading"}
        >
          {status === "loading" ? "Joining..." : "Subscribe"}
        </button>
      </form>
      {message && (
        <p className={`mailing-feedback ${status === "success" ? "ok" : "err"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
