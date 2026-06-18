import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { IDX_STOCK_UNIVERSE } from "@/lib/market_universe";

/**
 * GET /api/watchlists
 * List all watchlists with their stocks, enriched with latest scores from Supabase
 */
export async function GET() {
  try {
    const { data: watchlists, error } = await supabase
      .from("watchlists")
      .select("id, name, description, created_at")
      .order("created_at", { ascending: false });

    if (error) throw error;

    const today = new Date().toISOString().split("T")[0];

    // For each watchlist, fetch associated stocks
    const results = await Promise.all(
      (watchlists || []).map(async (wl: any) => {
        const { data: items } = await supabase
          .from("watchlist_items")
          .select("ticker")
          .eq("watchlist_id", wl.id);

        const tickers = (items || []).map((item: any) => {
          const t = item.ticker.toUpperCase();
          return t.endsWith(".JK") ? t : `${t}.JK`;
        });

        if (tickers.length === 0) {
          return { id: wl.id, name: wl.name, description: wl.description || "", stocks: [] };
        }

        // Fetch stocks from Supabase for score enrichment
        const { data: stockRows } = await supabase
          .from("stocks")
          .select("id, ticker, name, sector")
          .in("ticker", tickers);

        // Build map: ticker → stock row
        const stockMap: Record<string, any> = {};
        (stockRows || []).forEach((s: any) => { stockMap[s.ticker] = s; });

        // Fetch latest scores for these stocks
        const stockIds = (stockRows || []).map((s: any) => s.id);
        let scoreMap: Record<number, any> = {};

        if (stockIds.length > 0) {
          const { data: scoreRows } = await supabase
            .from("stock_scores")
            .select("stock_id, opportunity_score, confidence_score, classification, date")
            .in("stock_id", stockIds)
            .eq("date", today);

          (scoreRows || []).forEach((sc: any) => {
            scoreMap[sc.stock_id] = sc;
          });

          // If no data for today, try most recent available
          if (Object.keys(scoreMap).length === 0) {
            const { data: recentScores } = await supabase
              .from("stock_scores")
              .select("stock_id, opportunity_score, confidence_score, classification, date")
              .in("stock_id", stockIds)
              .order("date", { ascending: false })
              .limit(stockIds.length * 3);

            const seen = new Set<number>();
            (recentScores || []).forEach((sc: any) => {
              if (!seen.has(sc.stock_id)) {
                seen.add(sc.stock_id);
                scoreMap[sc.stock_id] = sc;
              }
            });
          }
        }

        // Assemble stocks array
        const stocks = tickers.map((ticker: string) => {
          const cleanTicker = ticker.toUpperCase();
          const stockRow = stockMap[cleanTicker];
          const stockInfo = IDX_STOCK_UNIVERSE.find((s) => s.ticker === cleanTicker) ||
                            IDX_STOCK_UNIVERSE.find((s) => s.ticker.startsWith(cleanTicker.replace(".JK", "")));
          const score = stockRow ? scoreMap[stockRow.id] : null;

          return {
            ticker: cleanTicker,
            name: stockRow?.name || stockInfo?.name || cleanTicker.replace(".JK", ""),
            sector: stockRow?.sector || stockInfo?.sector || "Unknown",
            price: null,
            opportunity_score: score?.opportunity_score ?? null,
            classification: score?.classification ?? null,
          };
        });

        return {
          id: wl.id,
          name: wl.name,
          description: wl.description || "",
          stocks,
        };
      })
    );

    return NextResponse.json(results);
  } catch (err: any) {
    console.error("Watchlists GET error:", err);
    return NextResponse.json([]);
  }
}

/**
 * POST /api/watchlists
 * Create a new watchlist
 */
export async function POST(request: Request) {
  try {
    const { name, description } = await request.json();
    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("watchlists")
      .insert({ name, description: description || "" })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ ...data, stocks: [] }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
