import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { IDX_STOCK_UNIVERSE } from "@/lib/market_universe";

type RouteParams = { params: { id: string } };

/**
 * POST /api/watchlists/[id]/stocks
 * Add a stock to the watchlist
 */
export async function POST(request: Request, { params }: RouteParams) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const { ticker } = await request.json();
    if (!ticker) return NextResponse.json({ error: "ticker is required" }, { status: 400 });

    const { data, error } = await supabase
      .from("watchlist_items")
      .upsert({ watchlist_id: id, ticker: ticker.toUpperCase() }, { onConflict: "watchlist_id,ticker" })
      .select()
      .single();

    if (error) throw error;

    const stockInfo = IDX_STOCK_UNIVERSE.find((s) => s.ticker === ticker.toUpperCase() + ".JK") ||
                      IDX_STOCK_UNIVERSE.find((s) => s.ticker.startsWith(ticker.toUpperCase()));

    return NextResponse.json({
      ticker: ticker.toUpperCase(),
      name: stockInfo?.name || ticker,
      sector: stockInfo?.sector || "Unknown",
    }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
