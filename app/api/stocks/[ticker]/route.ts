import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import yahooFinance from "@/lib/yahoo";


export async function GET(request: Request, { params }: { params: { ticker: string } }) {
  try {
    const rawTicker = params.ticker.toUpperCase();
    const ticker = rawTicker.endsWith(".JK") ? rawTicker : `${rawTicker}.JK`;

    // 1. Get or create Stock record in Supabase
    let { data: stock, error: stockErr } = await supabase
      .from("stocks")
      .select("*")
      .eq("ticker", ticker)
      .maybeSingle();

    let info: any = null;
    try {
      info = await yahooFinance.quote(ticker);
    } catch (err) {
      console.warn(`Failed to fetch fresh quote from yahoo-finance2 for ${ticker}:`, err);
    }

    if (!stock) {
      // Create it
      const { data: created, error: createErr } = await supabase
        .from("stocks")
        .insert({
          ticker,
          name: info?.longName || info?.shortName || rawTicker,
          sector: info?.sector || "N/A",
          industry: info?.industry || "N/A",
          market_cap: info?.marketCap || 0
        })
        .select("*")
        .single();

      if (createErr) {
        console.error("Supabase stock creation failed:", createErr);
      } else {
        stock = created;
      }
    }

    // 2. Fetch latest scores from Supabase
    let latestScore: any = null;
    if (stock) {
      const { data: score } = await supabase
        .from("stock_scores")
        .select("*")
        .eq("stock_id", stock.id)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      latestScore = score;
    }

    // 3. Return combined response
    const detail = {
      ticker: stock?.ticker || ticker,
      name: stock?.name || info?.longName || info?.shortName || rawTicker,
      sector: stock?.sector || info?.sector || "N/A",
      industry: stock?.industry || info?.industry || "N/A",
      market_cap: stock?.market_cap || info?.marketCap || 0,
      current_price: info?.regularMarketPrice || info?.currentPrice || 0,
      pe_ratio: info?.trailingPE || null,
      pb_ratio: info?.priceToBook || null,
      latest_score: {
        opportunity_score: latestScore?.opportunity_score ?? 50.0,
        confidence_score: latestScore?.confidence_score ?? 50.0,
        technical_score: latestScore?.technical_score ?? 50.0,
        flow_score: latestScore?.flow_score ?? 50.0,
        news_score: latestScore?.news_score ?? 50.0,
        fundamental_score: latestScore?.fundamental_score ?? 50.0,
        risk_score: latestScore?.risk_score ?? 50.0,
        classification: latestScore?.classification ?? "AVOID",
        ai_summary: latestScore?.ai_summary ?? "Saham ini belum dianalisis oleh AI Agent hari ini.",
        bull_case: latestScore?.bull_case ? latestScore.bull_case.split("\n") : [],
        bear_case: latestScore?.bear_case ? latestScore.bear_case.split("\n") : [],
        technical_data: latestScore?.technical_data ?? {},
        fundamental_data: latestScore?.fundamental_data ?? {},
        flow_data: latestScore?.flow_data ?? {},
        risk_data: latestScore?.risk_data ?? {},
        news_data: latestScore?.news_data ?? { articles: [] }
      }
    };

    return NextResponse.json(detail);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
