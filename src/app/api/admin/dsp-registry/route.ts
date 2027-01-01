import { verifyAdminRequest } from "@/lib/admin-auth";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getAllDspIntegrations } from "@/lib/dsp-registry";
import { recomputeAllEditions } from "@/lib/pipeline";
import { getAvailableEditions } from "@/lib/queries";

export async function GET(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "read_only");
  if (!auth.ok) return auth.response;

  const db = getDb();
  return NextResponse.json({
    integrations: getAllDspIntegrations(db),
    weeklyEditions: getAvailableEditions("weekly"),
    monthlyEditions: getAvailableEditions("monthly"),
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await verifyAdminRequest(req, "chart_admin");
  if (!auth.ok) return auth.response;

  const db = getDb();
  const body = (await req.json()) as {
    action?: "update_weight" | "update_edition_status";
    dspSlug?: string;
    platformWeight?: number;
    includeInAggregate?: boolean;
    editionId?: string;
    editionStatus?: "preliminary" | "finalized";
  };

  if (body.action === "update_edition_status" && body.editionId && body.editionStatus) {
    db.prepare(
      "UPDATE chart_editions SET edition_status = ?, last_updated_at = ? WHERE id = ?"
    ).run(body.editionStatus, new Date().toISOString(), body.editionId);
    return NextResponse.json({
      ok: true,
      weeklyEditions: getAvailableEditions("weekly"),
      monthlyEditions: getAvailableEditions("monthly"),
    });
  }

  if (!body.dspSlug) {
    return NextResponse.json({ ok: false, error: "Missing dspSlug" }, { status: 400 });
  }

  if (typeof body.platformWeight === "number" && Number.isFinite(body.platformWeight)) {
    const clamped = Math.max(0, Math.min(3, Number(body.platformWeight.toFixed(2))));
    db.prepare("UPDATE dsp_integrations SET platform_weight = ? WHERE dsp_slug = ?").run(
      clamped,
      body.dspSlug
    );
  }

  if (typeof body.includeInAggregate === "boolean") {
    db.prepare("UPDATE dsp_integrations SET include_in_aggregate = ? WHERE dsp_slug = ?").run(
      body.includeInAggregate ? 1 : 0,
      body.dspSlug
    );
  }

  recomputeAllEditions(db);

  return NextResponse.json({
    ok: true,
    integrations: getAllDspIntegrations(db),
  });
}
