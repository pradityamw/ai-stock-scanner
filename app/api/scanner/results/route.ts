import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

// In-memory fallback scan state (survives within a single serverless function invocation)
let scanState = {
  is_running: false,
  progress: 0,
  message: "Idle",
  last_run: null as string | null,
  results: [] as any[]
};

export async function GET() {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 7);
    const sinceStr = since.toISOString().split("T")[0];

    const { data: latestScores } = await supabase
      .from("stock_scores")
      .select(`
        opportunity_score,
        confidence_score,
        classification,
        ai_summary,
        technical_score,
        flow_score,
        news_score,
        fundamental_score,
        risk_score,
        date,
        technical_data,
        flow_data,
        risk_data,
        fundamental_data,
        stocks ( ticker, name, sector )
      `)
      .gte("date", sinceStr)
      .order("opportunity_score", { ascending: false })
      .limit(20);

    if (latestScores && latestScores.length > 0) {
      const results = latestScores.map((row: any) => ({
        ticker:            row.stocks?.ticker  || "N/A",
        name:              row.stocks?.name    || "N/A",
        sector:            row.stocks?.sector  || "N/A",
        opportunity_score: row.opportunity_score || 0,
        confidence_score:  row.confidence_score  || 0,
        classification:    row.classification    || "NEUTRAL",
        ai_summary:        row.ai_summary        || "",
        price:             row.technical_data?.price || 0,
        scores: {
          technical:   row.technical_score   || 0,
          flow:        row.flow_score        || 0,
          news:        row.news_score        || 0,
          fundamental: row.fundamental_score || 0,
          risk:        row.risk_score        || 0
        },
        technical_data:   row.technical_data   || {},
        flow_data:        row.flow_data        || {},
        risk_data:        row.risk_data        || {},
        fundamental_data: row.fundamental_data || {},
        date: row.date
      }));
      return NextResponse.json(results);
    }

    return NextResponse.json(scanState.results);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
