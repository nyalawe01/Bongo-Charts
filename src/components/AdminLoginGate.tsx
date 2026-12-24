"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "Invalid credentials. Please try again.");
        setLoading(false);
        return;
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        flex: 1,
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "40px 20px",
        background: "#F7F8FA",
        color: "#111827",
        fontFamily: "var(--adm-font)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: "#FFFFFF",
          border: "1px solid #E5E7EB",
          borderRadius: "10px",
          padding: "32px 28px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
          <div
            style={{
              width: "28px",
              height: "28px",
              borderRadius: "6px",
              background: "#111827",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "11px",
              fontWeight: 700,
            }}
          >
            BC
          </div>
          <span style={{ fontSize: "13px", fontWeight: 600, color: "#111827" }}>
            Bongo Charts Intelligence
          </span>
        </div>

        <h1 style={{ margin: "0 0 6px", fontSize: "20px", fontWeight: 600, letterSpacing: "-0.02em", color: "#111827" }}>
          Sign in to Admin Workspace
        </h1>
        <p style={{ margin: "0 0 24px", fontSize: "13px", color: "#6B7280", lineHeight: 1.5 }}>
          Private performance intelligence, automated ingestion monitoring, and editorial publishing.
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
            <label htmlFor="curator-email" style={{ fontSize: "12px", fontWeight: 500, color: "#374151" }}>
              Work email
            </label>
            <input
              id="curator-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@bongo-chart.com"
              autoComplete="email"
              required
              className="adm-input"
              style={{ width: "100%", padding: "9px 11px" }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
            <label htmlFor="curator-password" style={{ fontSize: "12px", fontWeight: 500, color: "#374151" }}>
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="curator-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                required
                className="adm-input"
                style={{ width: "100%", padding: "9px 56px 9px 11px" }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: "absolute",
                  right: "8px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  color: "#6B7280",
                  fontSize: "11.5px",
                  fontWeight: 500,
                  cursor: "pointer",
                  padding: "4px",
                }}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              style={{
                padding: "9px 11px",
                borderRadius: "6px",
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#B91C1C",
                fontSize: "12.5px",
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="adm-btn adm-btn-primary"
            style={{ width: "100%", padding: "10px 14px", marginTop: "6px", fontSize: "13px" }}
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
