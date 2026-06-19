import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET() {
  try {
    // Ambil 7 hari ke belakang supaya tetap muncul meski scanner jalan kemarin
    const since = new Date();
    since.setDate(since.getDate() - 7);
    const sinceStr = since.toISOString().split("T")[0];

    const { data: scores, error } = await supabase
      .from("stock_scores")
      .select(`
        opportunity_score,
        confidence_score,
        flow_score,
        technical_score,
        risk_score,
        ai_summary,
        date,
        stocks (
          ticker,
          name,
          sector
        )
      `)
      .eq("classification", "INTRADAY")
      .gte("date", sinceStr)
      .order("opportunity_score", { ascending: false })
      .limit(10);

    if (error) {
      console.error("Supabase error fetching intraday stocks:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!scores || scores.length === 0) {
      return NextResponse.json([]);
    }

    const formatted = scores.map((item: any) => ({
      ticker: item.stocks.ticker,
      name: item.stocks.name,
      sector: item.stocks.sector,
      opportunity_score: item.opportunity_score,
      confidence_score: item.confidence_score,
      flow_score: item.flow_score,
      technical_score: item.technical_score,
      risk_score: item.risk_score,
      ai_summary: item.ai_summary,
      date: item.date
    }));

    return NextResponse.json(formatted);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
