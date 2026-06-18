import { NextResponse } from "next/server";

// Shared mutable scan status — in a serverless env this is per-invocation only.
// For multi-request polling, Supabase table "scan_status" is used as the source of truth.
import { supabase } from "@/lib/supabase";

export async function GET() {
  try {
    const { data, error } = await supabase
      .from("scan_status")
      .select("*")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      return NextResponse.json({
        is_running: data.is_running ?? false,
        progress: data.progress ?? 0,
        message: data.message ?? "Idle",
        last_run: data.last_run ?? null
      });
    }

    // No DB — return default idle state
    return NextResponse.json({
      is_running: false,
      progress: 0,
      message: "Idle",
      last_run: null
    });
  } catch (err: any) {
    return NextResponse.json({
      is_running: false,
      progress: 0,
      message: "Idle",
      last_run: null
    });
  }
}

export const dynamic = "force-dynamic";
