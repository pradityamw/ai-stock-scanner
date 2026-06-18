import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(request: Request, { params }: { params: { ticker: string } }) {
  try {
    const rawTicker = params.ticker.toUpperCase();
    const ticker = rawTicker.endsWith(".JK") ? rawTicker : `${rawTicker}.JK`;

    const { data: stock } = await supabase
      .from("stocks")
      .select("id")
      .eq("ticker", ticker)
      .maybeSingle();

    if (!stock) {
      return NextResponse.json([]);
    }

    const { data: scores, error } = await supabase
      .from("stock_scores")
      .select("date, opportunity_score, technical_score, flow_score, risk_score")
      .eq("stock_id", stock.id)
      .order("date", { ascending: true })
      .limit(30);

    if (error) throw error;

    return NextResponse.json(scores.map(s => ({
      date: s.date,
      opportunity_score: s.opportunity_score,
      technical_score: s.technical_score,
      flow_score: s.flow_score,
      risk_score: s.risk_score
    })));

  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
