import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { IDX_STOCK_UNIVERSE } from "@/lib/market_universe";

/**
 * GET /api/market/sectors/[sector]/stocks
 * Ambil semua saham di sektor ini beserta data score, harga, fundamental, dan berita.
 * Sumber data: IDX_STOCK_UNIVERSE (universe statis) + Supabase (data scanner terbaru)
 */
export async function GET(
  _req: Request,
  { params }: { params: { sector: string } }
) {
  try {
    const sector = decodeURIComponent(params.sector);

    // 1. Ambil daftar saham dari universe statis berdasarkan sektor
    const universeStocks = IDX_STOCK_UNIVERSE.filter(
      (s) => s.sector.toLowerCase() === sector.toLowerCase()
    );

    if (universeStocks.length === 0) {
      return NextResponse.json([]);
    }

    const tickers = universeStocks.map((s) => s.ticker);

    // 2. Ambil stock_id dari Supabase untuk ticker-ticker tersebut
    const { data: dbStocks } = await supabase
      .from("stocks")
      .select("id, ticker, market_cap")
      .in("ticker", tickers);

    const dbStockMap: Record<string, { id: number; market_cap: number }> = {};
    (dbStocks || []).forEach((s: any) => {
      dbStockMap[s.ticker] = { id: s.id, market_cap: s.market_cap };
    });

    // 3. Ambil latest scores untuk semua saham yang ada di DB
    const stockIds = Object.values(dbStockMap).map((s) => s.id);
    let scoreMap: Record<number, any> = {};

    if (stockIds.length > 0) {
      // Ambil satu score terbaru per stock_id
      const { data: scores } = await supabase
        .from("stock_scores")
        .select(`
          stock_id,
          date,
          opportunity_score,
          confidence_score,
          technical_score,
          flow_score,
          fundamental_score,
          news_score,
          classification,
          ai_summary,
          bull_case,
          bear_case,
          technical_data,
          fundamental_data,
          news_data
        `)
        .in("stock_id", stockIds)
        .order("date", { ascending: false });

      // Ambil hanya satu entri terbaru per stock_id
      (scores || []).forEach((sc: any) => {
        if (!scoreMap[sc.stock_id]) {
          scoreMap[sc.stock_id] = sc;
        }
      });
    }

    // 4. Gabungkan data universe + Supabase scores
    const result = universeStocks.map((u) => {
      const db = dbStockMap[u.ticker];
      const score = db ? scoreMap[db.id] : null;

      let newsData = score?.news_data ?? { articles: [] };
      if (newsData && newsData.articles && typeof newsData.articles === "object" && newsData.articles.articles) {
        newsData = {
          summary: newsData.articles.summary || "Analisis sentimen berita.",
          articles: newsData.articles.articles || []
        };
      }

      return {
        ticker: u.ticker,
        name: u.name,
        sector: u.sector,
        market_cap: db?.market_cap ?? 0,
        price: score?.technical_data?.price ?? 0,
        fundamental_data: score?.fundamental_data ?? null,
        news_data: newsData,
        latest_score: score
          ? {
              opportunity_score: score.opportunity_score,
              confidence_score: score.confidence_score,
              technical_score: score.technical_score,
              flow_score: score.flow_score,
              fundamental_score: score.fundamental_score,
              news_score: score.news_score,
              classification: score.classification,
              ai_summary: score.ai_summary,
              bull_case: score.bull_case,
              bear_case: score.bear_case,
              date: score.date,
            }
          : null,
      };
    });

    // Sort: saham dengan score tertinggi di atas, tanpa score di bawah
    result.sort((a, b) => {
      const sa = a.latest_score?.opportunity_score ?? -1;
      const sb = b.latest_score?.opportunity_score ?? -1;
      return sb - sa;
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("Sector stocks fetch error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
