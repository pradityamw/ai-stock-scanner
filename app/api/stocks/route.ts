import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { IDX_STOCK_UNIVERSE } from "@/lib/market_universe";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const sector = searchParams.get("sector");
    const search = searchParams.get("search");

    // Try fetching from Supabase
    let query = supabase.from("stocks").select("*");

    if (sector) {
      query = query.eq("sector", sector);
    }

    if (search) {
      query = query.or(`ticker.ilike.%${search}%,name.ilike.%${search}%`);
    }

    const { data: stocks, error } = await query;

    if (error || !stocks || stocks.length === 0) {
      // Fallback to static registry
      let filtered = IDX_STOCK_UNIVERSE;
      if (sector) {
        filtered = filtered.filter((s) => s.sector === sector);
      }
      if (search) {
        const term = search.toUpperCase();
        filtered = filtered.filter((s) => s.ticker.includes(term) || s.name.toUpperCase().includes(term));
      }
      return NextResponse.json(filtered.map((s, idx) => ({
        id: idx + 1,
        ticker: s.ticker,
        name: s.name,
        sector: s.sector
      })));
    }

    // Attach latest scores to each stock
    const result = await Promise.all(
      stocks.map(async (stock) => {
        const { data: score } = await supabase
          .from("stock_scores")
          .select("opportunity_score, classification, confidence_score, technical_score, flow_score, fundamental_score, news_score, technical_data, fundamental_data, news_data")
          .eq("stock_id", stock.id)
          .order("date", { ascending: false })
          .limit(1)
          .maybeSingle();

        let newsData = score?.news_data ?? { articles: [] };
        if (newsData && newsData.articles && typeof newsData.articles === "object" && newsData.articles.articles) {
          newsData = {
            summary: newsData.articles.summary || "Analisis sentimen berita.",
            articles: newsData.articles.articles || []
          };
        }

        return {
          id: stock.id,
          ticker: stock.ticker,
          name: stock.name,
          sector: stock.sector,
          market_cap: stock.market_cap,
          price: score?.technical_data?.price ?? 0,
          fundamental_data: score?.fundamental_data ?? null,
          news_data: newsData,
          latest_score: score ? {
            opportunity_score: score.opportunity_score,
            classification: score.classification,
            confidence_score: score.confidence_score,
            technical_score: score.technical_score,
            flow_score: score.flow_score,
            fundamental_score: score.fundamental_score,
            news_score: score.news_score
          } : null
        };
      })
    );

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
