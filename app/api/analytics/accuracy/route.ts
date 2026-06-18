import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * GET /api/analytics/accuracy
 * Returns win-rate and average return per classification,
 * computed from scan_accuracy table entries where actual prices are known.
 */
export async function GET() {
  try {
    const { data, error } = await supabase
      .from("scan_accuracy")
      .select("*")
      .not("actual_price_1d", "is", null)
      .order("recommendation_date", { ascending: false })
      .limit(500);

    if (error) throw error;
    const rows = data || [];

    // ── Compute stats per classification ──────────────────────────────────
    const stats: Record<string, {
      total: number;
      wins_1d: number;
      wins_3d: number;
      wins_5d: number;
      sum_return_1d: number;
      sum_return_3d: number;
      sum_return_5d: number;
    }> = {};

    const classNames = ["INTRADAY", "SWING", "LONGTERM"];
    classNames.forEach((c) => {
      stats[c] = { total: 0, wins_1d: 0, wins_3d: 0, wins_5d: 0, sum_return_1d: 0, sum_return_3d: 0, sum_return_5d: 0 };
    });

    rows.forEach((row: any) => {
      const cls = row.classification;
      if (!stats[cls]) return;
      stats[cls].total++;

      const entry = row.entry_price;
      if (!entry || entry <= 0) return;

      if (row.actual_price_1d) {
        const ret = ((row.actual_price_1d - entry) / entry) * 100;
        stats[cls].sum_return_1d += ret;
        if (ret >= 1.5) stats[cls].wins_1d++;
      }
      if (row.actual_price_3d) {
        const ret = ((row.actual_price_3d - entry) / entry) * 100;
        stats[cls].sum_return_3d += ret;
        if (ret >= 2.0) stats[cls].wins_3d++;
      }
      if (row.actual_price_5d) {
        const ret = ((row.actual_price_5d - entry) / entry) * 100;
        stats[cls].sum_return_5d += ret;
        if (ret >= 3.0) stats[cls].wins_5d++;
      }
    });

    const result = classNames.map((cls) => {
      const s = stats[cls];
      const n = s.total || 1;
      return {
        classification: cls,
        total_calls: s.total,
        win_rate_1d: s.total > 0 ? Math.round((s.wins_1d / n) * 1000) / 10 : null,
        win_rate_3d: s.total > 0 ? Math.round((s.wins_3d / n) * 1000) / 10 : null,
        win_rate_5d: s.total > 0 ? Math.round((s.wins_5d / n) * 1000) / 10 : null,
        avg_return_1d: s.total > 0 ? Math.round((s.sum_return_1d / n) * 100) / 100 : null,
        avg_return_3d: s.total > 0 ? Math.round((s.sum_return_3d / n) * 100) / 100 : null,
        avg_return_5d: s.total > 0 ? Math.round((s.sum_return_5d / n) * 100) / 100 : null,
      };
    });

    // ── Recent calls (last 30) ────────────────────────────────────────────
    const recent = rows.slice(0, 30).map((row: any) => ({
      ticker: row.ticker,
      classification: row.classification,
      recommendation_date: row.recommendation_date,
      entry_price: row.entry_price,
      opportunity_score: row.opportunity_score,
      actual_price_1d: row.actual_price_1d,
      actual_price_3d: row.actual_price_3d,
      actual_price_5d: row.actual_price_5d,
      return_1d: row.actual_price_1d && row.entry_price
        ? Math.round(((row.actual_price_1d - row.entry_price) / row.entry_price) * 10000) / 100
        : null,
      return_5d: row.actual_price_5d && row.entry_price
        ? Math.round(((row.actual_price_5d - row.entry_price) / row.entry_price) * 10000) / 100
        : null,
    }));

    return NextResponse.json({ stats: result, recent, total_tracked: rows.length });
  } catch (err: any) {
    console.error("Accuracy GET error:", err);
    return NextResponse.json({ stats: [], recent: [], total_tracked: 0 });
  }
}

/**
 * POST /api/analytics/accuracy
 * Triggered by the scanner after a run completes.
 * Logs each recommendation to scan_accuracy for future tracking.
 * Also backfills actual prices for past records using Yahoo Finance.
 */
export async function POST(request: Request) {
  try {
    const { recommendations } = await request.json() as {
      recommendations: Array<{
        ticker: string;
        classification: string;
        entry_price: number;
        opportunity_score: number;
        recommendation_date: string;
      }>
    };

    if (!recommendations || recommendations.length === 0) {
      return NextResponse.json({ message: "No recommendations to log." });
    }

    // Insert new recommendations
    const inserts = recommendations
      .filter((r) => r.classification !== "AVOID" && r.classification !== "NEUTRAL")
      .map((r) => ({
        ticker: r.ticker,
        classification: r.classification,
        entry_price: r.entry_price,
        opportunity_score: r.opportunity_score,
        recommendation_date: r.recommendation_date,
      }));

    if (inserts.length > 0) {
      await supabase.from("scan_accuracy").upsert(inserts, { onConflict: "ticker,recommendation_date" });
    }

    // Backfill actual prices for older unresolved records
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 8);
    const { data: pending } = await supabase
      .from("scan_accuracy")
      .select("id, ticker, recommendation_date, entry_price")
      .is("actual_price_5d", null)
      .lt("recommendation_date", cutoff.toISOString().split("T")[0])
      .limit(20);

    if (pending && pending.length > 0) {
      const { default: yahooFinance } = await import("@/lib/yahoo");
      for (const rec of pending as any[]) {
        try {
          const startDate = new Date(rec.recommendation_date);
          const endDate   = new Date(startDate);
          endDate.setDate(endDate.getDate() + 8);
          const hist = await yahooFinance.historical(rec.ticker, {
            period1: startDate.toISOString().split("T")[0],
            period2: endDate.toISOString().split("T")[0],
            interval: "1d",
          }).catch(() => null);

          if (!hist || hist.length < 2) continue;
          const closes = hist.map((h: any) => h.close).filter(Boolean);

          await supabase.from("scan_accuracy").update({
            actual_price_1d: closes[1] ?? null,
            actual_price_3d: closes[3] ?? null,
            actual_price_5d: closes[5] ?? null,
          }).eq("id", rec.id);
        } catch (_) {}
      }
    }

    return NextResponse.json({ message: `Logged ${inserts.length} recommendations.` });
  } catch (err: any) {
    console.error("Accuracy POST error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
