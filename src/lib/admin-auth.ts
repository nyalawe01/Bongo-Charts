import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "./supabase";
import { getRedisClient } from "./redis";

export type AdminRole = "super_admin" | "chart_admin" | "data_curator" | "read_only";

const ROLE_RANK: Record<AdminRole, number> = {
  read_only: 1,
  data_curator: 2,
  chart_admin: 3,
  super_admin: 4,
};

export interface VerifiedAdminActor {
  id: string;
  email: string;
  role: AdminRole;
  authMethod: "supabase_jwt" | "ingest_secret" | "dev_bypass";
}

/**
 * Verifies an administrative request using:
 * 1. Server-to-server Bearer INGEST_SECRET / ADMIN_API_SECRET (for GitHub Actions & cron)
 * 2. Supabase Auth JWT (Bearer token) verified against public.admin_users RBAC table
 *
 * Never trusts spoofable custom headers.
 */
export async function verifyAdminRequest(
  request: Request,
  minimumRole: AdminRole = "data_curator"
): Promise<{ ok: true; actor: VerifiedAdminActor } | { ok: false; response: NextResponse }> {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const serverSecret = process.env.ADMIN_API_SECRET || process.env.INGEST_SECRET || "";
  if (serverSecret && token && token === serverSecret) {
    return {
      ok: true,
      actor: {
        id: "system-automation",
        email: "automation@bongocharts.tz",
        role: "super_admin",
        authMethod: "ingest_secret",
      },
    };
  }

  // Verify Supabase Auth JWT + RBAC role
  const supabase = getSupabaseAdmin();
  if (supabase && token) {
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data?.user) {
      const { data: adminRow } = await supabase
        .from("admin_users")
        .select("role, is_active")
        .eq("id", data.user.id)
        .maybeSingle();

      if (!adminRow || !adminRow.is_active) {
        return {
          ok: false,
          response: NextResponse.json(
            { ok: false, error: "Forbidden: user is not an active administrator." },
            { status: 403 }
          ),
        };
      }

      const role = adminRow.role as AdminRole;
      if ((ROLE_RANK[role] ?? 0) < ROLE_RANK[minimumRole]) {
        return {
          ok: false,
          response: NextResponse.json(
            { ok: false, error: `Forbidden: requires ${minimumRole} role.` },
            { status: 403 }
          ),
        };
      }

      return {
        ok: true,
        actor: {
          id: data.user.id,
          email: data.user.email || "",
          role,
          authMethod: "supabase_jwt",
        },
      };
    }
  }

  // Enforce auth when ENFORCE_ADMIN_AUTH=true or in production when ADMIN_API_SECRET is configured
  const enforce =
    process.env.ENFORCE_ADMIN_AUTH === "true" || Boolean(process.env.ADMIN_API_SECRET);
  if (enforce) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: "Unauthorized: valid administrator session required." },
        { status: 401 }
      ),
    };
  }

  // Controlled local/initial transition fallback when ENFORCE_ADMIN_AUTH is not yet toggled on
  return {
    ok: true,
    actor: {
      id: "local-curator",
      email: "curator@bongocharts.tz",
      role: "super_admin",
      authMethod: "dev_bypass",
    },
  };
}

/**
 * Simple Upstash Redis sliding-window rate limiter (fails open if Redis is unavailable).
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  try {
    const redis = getRedisClient();
    if (!redis) return { allowed: true, remaining: limit };
    const redisKey = `bongo:rl:${key}`;
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.expire(redisKey, windowSeconds);
    }
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
    };
  } catch {
    return { allowed: true, remaining: limit };
  }
}

/**
 * Records an immutable administrative audit log in Supabase when configured.
 */
export async function logAdminAction(params: {
  actor: VerifiedAdminActor;
  action: string;
  resourceType: string;
  resourceId?: string;
  payload?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) return;
    await supabase.from("admin_audit_logs").insert({
      actor_id: params.actor.id,
      actor_email: params.actor.email,
      actor_role: params.actor.role,
      action: params.action,
      resource_type: params.resourceType,
      resource_id: params.resourceId ?? null,
      payload: params.payload ?? {},
      ip_address: params.ipAddress ?? null,
    });
  } catch {
    // Non-blocking audit log fallback
  }
}
