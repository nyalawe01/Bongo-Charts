import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  checkRateLimit,
  createAdminSessionToken,
  logAdminAction,
  type AdminRole,
} from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase";

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  const rl = await checkRateLimit(`admin-login:${ip}`, 12, 900);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many login attempts. Please try again in 15 minutes." },
      { status: 429 }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = (await request.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const email = (body.email || "").trim().toLowerCase();
  const password = (body.password || "").trim();

  if (!password) {
    return NextResponse.json(
      { ok: false, error: "Please enter your curator password." },
      { status: 400 }
    );
  }

  let authenticatedActor: { id: string; email: string; role: AdminRole } | null = null;

  // 1. Check configured environment credentials (ADMIN_PASSWORD / CURATOR_PASSWORD / ADMIN_API_SECRET)
  const envPassword =
    process.env.ADMIN_PASSWORD ||
    process.env.CURATOR_PASSWORD ||
    process.env.ADMIN_API_SECRET ||
    "";
  const envEmail = (process.env.ADMIN_EMAIL || "info@bongo-chart.com").trim().toLowerCase();

  if (envPassword && safeEqual(password, envPassword)) {
    if (!process.env.ADMIN_EMAIL || !email || email === envEmail) {
      authenticatedActor = {
        id: "env-curator",
        email: email || envEmail,
        role: "super_admin",
      };
    }
  }

  // 2. Fallback: verify via Supabase Auth + admin_users table if configured
  if (!authenticatedActor && email) {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (!error && data?.user) {
        const { data: adminRow } = await supabase
          .from("admin_users")
          .select("role, is_active")
          .eq("id", data.user.id)
          .maybeSingle();

        if (adminRow?.is_active) {
          authenticatedActor = {
            id: data.user.id,
            email: data.user.email || email,
            role: (adminRow.role as AdminRole) || "data_curator",
          };
        }
      }
    }
  }

  if (!authenticatedActor) {
    return NextResponse.json(
      { ok: false, error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const sessionToken = createAdminSessionToken(authenticatedActor);

  await logAdminAction({
    actor: { ...authenticatedActor, authMethod: "session_cookie" },
    action: "curator_login",
    resourceType: "auth",
    ipAddress: ip,
  });

  const response = NextResponse.json({
    ok: true,
    actor: authenticatedActor,
  });

  response.cookies.set(ADMIN_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  });

  return response;
}
