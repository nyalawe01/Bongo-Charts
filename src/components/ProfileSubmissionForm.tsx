"use client";

import React, { useState } from "react";
import { Mic2, Users } from "lucide-react";

type RoleType = "artist" | "creator";

const SOCIAL_FIELDS = [
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourhandle or @yourhandle" },
  { key: "tiktok", label: "TikTok", placeholder: "https://tiktok.com/@yourhandle or @yourhandle" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourchannel" },
  { key: "x", label: "X (Twitter)", placeholder: "https://x.com/yourhandle or @yourhandle" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourpage" },
] as const;

const DSP_FIELDS = [
  { key: "spotify", label: "Spotify", placeholder: "https://open.spotify.com/artist/..." },
  { key: "apple_music", label: "Apple Music", placeholder: "https://music.apple.com/tz/artist/..." },
  { key: "audiomack", label: "Audiomack", placeholder: "https://audiomack.com/yourhandle" },
  { key: "boomplay", label: "Boomplay", placeholder: "https://www.boomplay.com/artists/..." },
  { key: "shazam", label: "Shazam", placeholder: "https://www.shazam.com/artist/..." },
  { key: "deezer", label: "Deezer", placeholder: "https://www.deezer.com/artist/..." },
] as const;

export function ProfileSubmissionForm() {
  const [role, setRole] = useState<RoleType>("artist");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [stageName, setStageName] = useState("");
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>({});
  const [dspLinks, setDspLinks] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  const handleSocialChange = (key: string, value: string) => {
    setSocialLinks((prev) => ({ ...prev, [key]: value }));
  };

  const handleDspChange = (key: string, value: string) => {
    setDspLinks((prev) => ({ ...prev, [key]: value }));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("sending");
    setFeedback("");

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          email,
          phone,
          stageName,
          socialLinks,
          dspLinks: role === "artist" ? dspLinks : {},
          notes,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setFeedback(data.error || "Could not submit your profile.");
        return;
      }

      setStatus("sent");
      setFeedback(
        data.message ||
          "Thank you! Your profile has been submitted for verification and tracking."
      );
      setFullName("");
      setEmail("");
      setPhone("");
      setStageName("");
      setSocialLinks({});
      setDspLinks({});
      setNotes("");
    } catch {
      setStatus("error");
      setFeedback(
        "Network error. Please email charts@bongo-chart.com directly."
      );
    }
  }

  return (
    <form onSubmit={handleSubmit} className="bc-contact-form" noValidate>
      {/* Role Selector */}
      <div className="bc-contact-field">
        <label>I am submitting as *</label>
        <div className="bc-submit-role-grid" role="radiogroup" aria-label="Profile type">
          <button
            type="button"
            role="radio"
            aria-checked={role === "artist"}
            onClick={() => {
              setRole("artist");
              setFeedback("");
              if (status === "error") setStatus("idle");
            }}
            className={`bc-submit-role-btn ${role === "artist" ? "is-active" : ""}`}
          >
            <Mic2 size={18} strokeWidth={2} aria-hidden="true" />
            <span>
              <strong>Artist</strong>
              <small>Social media &amp; DSP links</small>
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={role === "creator"}
            onClick={() => {
              setRole("creator");
              setFeedback("");
              if (status === "error") setStatus("idle");
            }}
            className={`bc-submit-role-btn ${role === "creator" ? "is-active" : ""}`}
          >
            <Users size={18} strokeWidth={2} aria-hidden="true" />
            <span>
              <strong>Content Creator</strong>
              <small>Social media links only</small>
            </span>
          </button>
        </div>
      </div>

      {/* Identity & Contact Information */}
      <div className="bc-contact-row">
        <div className="bc-contact-field">
          <label htmlFor="submit-full-name">Full Name *</label>
          <input
            id="submit-full-name"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your legal or full name"
            className="bc-contact-input"
          />
        </div>

        <div className="bc-contact-field">
          <label htmlFor="submit-stage-name">
            {role === "artist" ? "Artist / Stage Name *" : "Creator Name *"}
          </label>
          <input
            id="submit-stage-name"
            type="text"
            required
            value={stageName}
            onChange={(e) => setStageName(e.target.value)}
            placeholder={
              role === "artist"
                ? "e.g. Diamond Platnumz, Kaje Double Killer"
                : "Your public creator name"
            }
            className="bc-contact-input"
          />
        </div>
      </div>

      <div className="bc-contact-row">
        <div className="bc-contact-field">
          <label htmlFor="submit-email">Email Address *</label>
          <input
            id="submit-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="bc-contact-input"
          />
        </div>

        <div className="bc-contact-field">
          <label htmlFor="submit-phone">Phone Number *</label>
          <input
            id="submit-phone"
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+255 7XX XXX XXX"
            className="bc-contact-input"
          />
        </div>
      </div>

      {/* Social Media Links (Artists & Content Creators) */}
      <fieldset className="bc-submit-fieldset">
        <legend>Social Media Links</legend>
        <p className="bc-submit-hint">
          {role === "creator"
            ? "Add at least one social media profile URL or @handle."
            : "Add your official social media profile URLs or @handles."}
        </p>
        <div className="bc-contact-row">
          {SOCIAL_FIELDS.map((field) => (
            <div className="bc-contact-field" key={field.key}>
              <label htmlFor={`submit-social-${field.key}`}>{field.label}</label>
              <input
                id={`submit-social-${field.key}`}
                type="text"
                value={socialLinks[field.key] ?? ""}
                onChange={(e) => handleSocialChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="bc-contact-input"
              />
            </div>
          ))}
        </div>
      </fieldset>

      {/* DSP / Streaming Links (Artists ONLY) */}
      {role === "artist" && (
        <fieldset className="bc-submit-fieldset">
          <legend>DSP &amp; Streaming Platform Links</legend>
          <p className="bc-submit-hint">
            Add links to your official artist pages on streaming platforms so our team can verify and track your catalog accurately.
          </p>
          <div className="bc-contact-row">
            {DSP_FIELDS.map((field) => (
              <div className="bc-contact-field" key={field.key}>
                <label htmlFor={`submit-dsp-${field.key}`}>{field.label}</label>
                <input
                  id={`submit-dsp-${field.key}`}
                  type="url"
                  value={dspLinks[field.key] ?? ""}
                  onChange={(e) => handleDspChange(field.key, e.target.value)}
                  placeholder={field.placeholder}
                  className="bc-contact-input"
                />
              </div>
            ))}
          </div>
        </fieldset>
      )}

      {/* Optional Additional Info */}
      <div className="bc-contact-field">
        <label htmlFor="submit-notes">Additional Notes (Optional)</label>
        <textarea
          id="submit-notes"
          rows={4}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            role === "artist"
              ? "Genre (e.g. Bongo Flava, Singeli, Gospel), recent single/album, or city..."
              : "Content category (e.g. Comedy, Lifestyle, Tech, Sports), city, or anything else we should know..."
          }
          className="bc-contact-input"
        />
      </div>

      <button
        type="submit"
        disabled={status === "sending"}
        className="bc-contact-submit"
      >
        {status === "sending"
          ? "Submitting..."
          : role === "artist"
          ? "Submit Artist Profile"
          : "Submit Creator Profile"}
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
