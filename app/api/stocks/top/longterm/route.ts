import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET() {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 7);
    const sinceStr = since.toISOString().split("T")[0];

    const { data: scores, error } = await supabase
      .from("stock_scores")
      .select(`
        opportunity_score,
        confidence_score,
        flow_score,
        fundamental_score,
        technical_score,
        news_score,
        risk_score,
        ai_summary,
        date,
        technical_data,
        fundamental_data,
        news_data,
        stocks (
          ticker,
          name,
          sector
        )
      `)
      .eq("classification", "LONGTERM")
      .gte("date", sinceStr)
      .order("opportunity_score", { ascending: false })
      .limit(10);

    if (error) {
      console.error("Supabase error fetching longterm stocks:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!scores || scores.length === 0) {
      return NextResponse.json([]);
    }

    const formatted = scores.map((item: any) => {
      let newsData = item.news_data ?? { articles: [] };
      if (newsData && newsData.articles && typeof newsData.articles === "object" && newsData.articles.articles) {
        newsData = {
          summary: newsData.articles.summary || "Analisis sentimen berita.",
          articles: newsData.articles.articles || []
        };
      }

      return {
        ticker: item.stocks.ticker,
        name: item.stocks.name,
        sector: item.stocks.sector,
        opportunity_score: item.opportunity_score,
        confidence_score: item.confidence_score,
        flow_score: item.flow_score ?? 50,
        technical_score: item.technical_score,
        risk_score: item.risk_score,
        ai_summary: item.ai_summary,
        date: item.date,
        fundamental_data: item.fundamental_data ?? null,
        news_data: newsData,
        price: item.technical_data?.price ?? 0,
        latest_score: {
          opportunity_score: item.opportunity_score,
          confidence_score: item.confidence_score,
          technical_score: item.technical_score,
          flow_score: item.flow_score ?? 50,
          fundamental_score: item.fundamental_score ?? 50,
          news_score: item.news_score ?? 50,
          risk_score: item.risk_score,
          classification: "LONGTERM"
        }
      };
    });

    return NextResponse.json(formatted);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
