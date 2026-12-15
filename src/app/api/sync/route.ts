import { NextResponse } from "next/server";
import { runFullTanzaniaSync } from "@/lib/pipeline";

export async function POST() {
  try {
    const summary = await runFullTanzaniaSync();
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run Tanzania DSP sync",
      },
      { status: 500 }
    );
  }
}
