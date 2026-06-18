import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * GET /api/reports
 * List all daily reports
 */
export async function GET() {
  try {
    const { data, error } = await supabase
      .from("daily_reports")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) throw error;

    return NextResponse.json(data || []);
  } catch (err: any) {
    // Return empty list if table doesn't exist yet
    return NextResponse.json([]);
  }
}

export const dynamic = "force-dynamic";
