import { NextResponse } from "next/server";
import { sectorAgent } from "@/lib/agents/sector";

export const dynamic    = "force-dynamic";
export const runtime    = "nodejs";
export const maxDuration = 55;

/**
 * GET /api/sectors
 * Returns sector rotation data for all 9 IDX sectors.
 * Fetches live historical prices from Yahoo Finance and calculates:
 *  - 1W / 1M / 3M returns per sector
 *  - Relative Strength vs IHSG
 *  - Rotation phase (Leading / Improving / Weakening / Lagging)
 *  - Economic cycle phase detection
 */
export async function GET() {
  try {
    const result = await sectorAgent.analyze();
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error("[Sectors API] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
