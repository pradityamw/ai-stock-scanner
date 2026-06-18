import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

type RouteParams = { params: { id: string; ticker: string } };

/**
 * DELETE /api/watchlists/[id]/stocks/[ticker]
 * Remove a stock from the watchlist
 */
export async function DELETE(_req: Request, { params }: RouteParams) {
  try {
    const id = parseInt(params.id);
    if (isNaN(id)) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const { error } = await supabase
      .from("watchlist_items")
      .delete()
      .eq("watchlist_id", id)
      .eq("ticker", params.ticker.toUpperCase());

    if (error) throw error;

    return NextResponse.json({ message: "Removed from watchlist" });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
