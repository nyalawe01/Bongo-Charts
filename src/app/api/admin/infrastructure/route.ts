import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin-auth";
import { getDataInfrastructureStatus } from "@/lib/intelligence";

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request, "read_only");
  if (!auth.ok) return auth.response;

  return NextResponse.json({ ok: true, data: getDataInfrastructureStatus() });
}
