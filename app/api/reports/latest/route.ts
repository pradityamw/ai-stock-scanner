import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * GET /api/reports/latest?report_type=PRE_MARKET
 * Get the most recent report of a given type
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const report_type = searchParams.get("report_type") || "PRE_MARKET";

    const { data, error } = await supabase
      .from("daily_reports")
      .select("*")
      .eq("report_type", report_type)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json({ error: "No report found" }, { status: 404 });
    }

    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
