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
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 20px",
        background: "#FFFFFF",
        color: "#000000",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "#FFFFFF",
          border: "1px solid rgba(0,0,0,0.16)",
          borderRadius: "16px",
          padding: "36px 28px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            marginBottom: "10px",
          }}
        >
          <span
            style={{
              width: "4px",
              height: "24px",
              background: "#000000",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontSize: "12px",
              fontWeight: 800,
              letterSpacing: "0.18em",
              color: "#000000",
              textTransform: "uppercase",
            }}
          >
            BONGO CHARTS
          </span>
        </div>

        <h1
          style={{
            margin: "0 0 8px 0",
            fontSize: "26px",
            fontWeight: 800,
            color: "#000000",
            letterSpacing: "-0.02em",
          }}
        >
          Curator Studio Login
        </h1>
        <p
          style={{
            margin: "0 0 28px 0",
            fontSize: "14px",
            color: "rgba(0,0,0,0.65)",
            lineHeight: 1.5,
          }}
        >
          Sign in with your curator credentials to manage charts, artist mappings, and platform syncs.
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="curator-email"
              style={{
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#000000",
              }}
            >
              Curator Email
            </label>
            <input
              id="curator-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@bongo-chart.com"
              autoComplete="email"
              required
              style={{
                width: "100%",
                padding: "12px 14px",
                background: "#FFFFFF",
                border: "1px solid rgba(0,0,0,0.22)",
                borderRadius: "10px",
                color: "#000000",
                fontSize: "15px",
                outline: "none",
              }}
            />
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            <label
              htmlFor="curator-password"
              style={{
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "#000000",
              }}
            >
              Password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="curator-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter curator password"
                autoComplete="current-password"
                required
                style={{
                  width: "100%",
                  padding: "12px 64px 12px 14px",
                  background: "#FFFFFF",
                  border: "1px solid rgba(0,0,0,0.22)",
                  borderRadius: "10px",
                  color: "#000000",
                  fontSize: "15px",
                  outline: "none",
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: "absolute",
                  right: "10px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  background: "transparent",
                  border: "none",
                  color: "#000000",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: "4px 6px",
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
                padding: "10px 12px",
                borderRadius: "8px",
                background: "#FFFFFF",
                border: "1px solid #000000",
                color: "#000000",
                fontSize: "13px",
                fontWeight: 700,
              }}
            >
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: "6px",
              width: "100%",
              padding: "13px 18px",
              borderRadius: "999px",
              border: "none",
              background: "#000000",
              color: "#FFFFFF",
              fontSize: "15px",
              fontWeight: 800,
              letterSpacing: "0.02em",
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? "Signing in..." : "Sign in to Curator Studio"}
          </button>
        </form>
      </div>
    </div>
  );
}
