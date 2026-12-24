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
        background: "#000000",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "#0d0d0d",
          border: "1px solid rgba(255,255,255,0.14)",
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
              background: "#F1920C",
              display: "inline-block",
            }}
          />
          <span
            style={{
              fontSize: "12px",
              fontWeight: 800,
              letterSpacing: "0.18em",
              color: "#F1920C",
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
            color: "#FFFFFF",
            letterSpacing: "-0.02em",
          }}
        >
          Curator Studio Login
        </h1>
        <p
          style={{
            margin: "0 0 28px 0",
            fontSize: "14px",
            color: "rgba(255,255,255,0.62)",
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
                color: "rgba(255,255,255,0.75)",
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
                background: "#000000",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: "10px",
                color: "#FFFFFF",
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
                color: "rgba(255,255,255,0.75)",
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
                  background: "#000000",
                  border: "1px solid rgba(255,255,255,0.18)",
                  borderRadius: "10px",
                  color: "#FFFFFF",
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
                  color: "rgba(255,255,255,0.6)",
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
                background: "rgba(239, 68, 68, 0.14)",
                border: "1px solid rgba(239, 68, 68, 0.4)",
                color: "#fca5a5",
                fontSize: "13px",
                fontWeight: 600,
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
              background: "#F1920C",
              color: "#000000",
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

export function AdminSessionBar({
  email,
  role,
}: {
  email: string;
  role: string;
}) {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      style={{
        maxWidth: "1280px",
        margin: "16px auto 0",
        padding: "12px 20px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "12px",
        flexWrap: "wrap",
        borderBottom: "1px solid rgba(255,255,255,0.12)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
        <span
          style={{
            fontSize: "11px",
            fontWeight: 800,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            padding: "4px 10px",
            borderRadius: "999px",
            background: "rgba(241,146,12,0.16)",
            color: "#F1920C",
            border: "1px solid rgba(241,146,12,0.4)",
          }}
        >
          CURATOR STUDIO · {role.replace("_", " ")}
        </span>
        <span style={{ fontSize: "13px", color: "rgba(255,255,255,0.72)" }}>
          Signed in as <strong style={{ color: "#FFFFFF" }}>{email}</strong>
        </span>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        disabled={signingOut}
        style={{
          padding: "8px 16px",
          borderRadius: "999px",
          background: "#161616",
          border: "1px solid rgba(255,255,255,0.2)",
          color: "#FFFFFF",
          fontSize: "13px",
          fontWeight: 700,
          cursor: signingOut ? "not-allowed" : "pointer",
        }}
      >
        {signingOut ? "Signing out..." : "Sign Out"}
      </button>
    </div>
  );
}
