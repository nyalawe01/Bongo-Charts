"use client";

import React, { useState } from "react";

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setFeedback("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, message }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; message?: string };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setFeedback(data.error || "Failed to send message.");
        return;
      }
      setStatus("sent");
      setFeedback(data.message || "Your message has been sent to info@bongo-chart.com.");
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch {
      setStatus("error");
      setFeedback("Network error. Please email info@bongo-chart.com directly.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bc-contact-form" noValidate>
      <div className="bc-contact-field">
        <label htmlFor="contact-name">Full Name *</label>
        <input
          id="contact-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your full name"
          className="bc-contact-input"
        />
      </div>

      <div className="bc-contact-row">
        <div className="bc-contact-field">
          <label htmlFor="contact-email">Email Address *</label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="bc-contact-input"
          />
        </div>

        <div className="bc-contact-field">
          <label htmlFor="contact-phone">Phone Number (Optional)</label>
          <input
            id="contact-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+255 7XX XXX XXX"
            className="bc-contact-input"
          />
        </div>
      </div>

      <div className="bc-contact-field">
        <label htmlFor="contact-message">Message *</label>
        <textarea
          id="contact-message"
          required
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Write your message here..."
          className="bc-contact-input"
        />
      </div>

      <button
        type="submit"
        disabled={status === "sending"}
        className="bc-contact-submit"
      >
        {status === "sending" ? "Sending..." : "Send Message"}
      </button>

      {feedback && (
        <p
          className={`bc-contact-feedback ${status === "error" ? "is-err" : "is-ok"}`}
          role="status"
        >
          {feedback}
        </p>
      )}
    </form>
  );
}
