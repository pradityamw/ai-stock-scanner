import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { fetchIDXForeignFlow } from "@/lib/idx_scraper";

/**
 * GET /api/market/foreign-flow?date=YYYY-MM-DD
 *
 * Returns IDX foreign net buy/sell data per saham.
 * Data di-cache di Supabase selama 1 hari agar tidak hit IDX terus-menerus.
 * Scraping otomatis — tidak perlu upload/download manual.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date") || new Date().toISOString().split("T")[0];

    // ── Check Supabase cache first ─────────────────────────────────────────
    const { data: cached } = await supabase
      .from("market_data_cache")
      .select("payload, updated_at")
      .eq("key", `foreign_flow_${dateParam}`)
      .single();

    if (cached?.payload) {
      const ageMs = Date.now() - new Date(cached.updated_at).getTime();
      const isMarketOpen = isIDXMarketOpen();
      // Use cache if: market closed (any age) OR market open but cache < 30 min old
      if (!isMarketOpen || ageMs < 30 * 60 * 1000) {
        return NextResponse.json({ ...cached.payload, from_cache: true });
      }
    }

    // ── Fetch fresh from IDX ───────────────────────────────────────────────
    const data = await fetchIDXForeignFlow(dateParam);

    // ── Save to cache ──────────────────────────────────────────────────────
    if (data.entries.length > 0) {
      await supabase
        .from("market_data_cache")
        .upsert(
          { key: `foreign_flow_${dateParam}`, payload: data, updated_at: new Date().toISOString() },
          { onConflict: "key" }
        );
      return NextResponse.json({ ...data, from_cache: false });
    }

    // ── Fallback: get recent scores from database ──────────────────────────
    const { data: recentScores } = await supabase
      .from("stock_scores")
      .select(`
        date,
        flow_data,
        stocks ( ticker )
      `)
      .order("date", { ascending: false })
      .limit(150);

    if (recentScores && recentScores.length > 0) {
      // Find the most recent date present in scores
      const latestDate = recentScores[0].date;
      const scoresForLatestDate = recentScores.filter((s: any) => s.date === latestDate);

      const fallbackEntries = scoresForLatestDate
        .map((s: any) => {
          const ticker = s.stocks?.ticker?.replace(".JK", "") || "";
          const flow = s.flow_data || {};
          const netBuy = flow.foreign_net_buy ?? 0;
          const signal = flow.foreign_signal || "UNKNOWN";
          if (signal === "UNKNOWN" && netBuy === 0) return null;
          return {
            ticker,
            ticker_full: `${ticker}.JK`,
            foreign_buy: netBuy > 0 ? netBuy : 0,
            foreign_sell: netBuy < 0 ? Math.abs(netBuy) : 0,
            foreign_net: netBuy,
            signal
          };
        })
        .filter(Boolean) as any[];

      if (fallbackEntries.length > 0) {
        const sorted = [...fallbackEntries].sort((a, b) => b.foreign_net - a.foreign_net);
        const top_buyers = sorted.slice(0, 10);
        const top_sellers = sorted.slice(-10).reverse();
        const total_net = fallbackEntries.reduce((sum, e) => sum + e.foreign_net, 0);

        return NextResponse.json({
          date: latestDate,
          entries: fallbackEntries,
          top_buyers,
          top_sellers,
          total_net,
          from_cache: false,
          fallback_from_db: true
        });
      }
    }

    return NextResponse.json({ ...data, from_cache: false });

  } catch (err: any) {
    console.error("Foreign flow API error:", err);
    return NextResponse.json({ entries: [], top_buyers: [], top_sellers: [], total_net: 0, error: err.message });
  }
}

// ---------------------------------------------------------------------------
// IDX market hours: Mon–Fri, 09:00–16:00 WIB (UTC+7)
// ---------------------------------------------------------------------------
function isIDXMarketOpen(): boolean {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const day  = wib.getUTCDay(); // 0=Sun, 6=Sat
  const hour = wib.getUTCHours();
  const min  = wib.getUTCMinutes();
  if (day === 0 || day === 6) return false;
  const minuteOfDay = hour * 60 + min;
  return minuteOfDay >= 9 * 60 && minuteOfDay <= 16 * 60;
}

export const dynamic = "force-dynamic";
