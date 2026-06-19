import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  sendTelegramNotification,
  formatDailyBriefing,
  formatStockAlert,
  DailyReportData,
  StockAlertData,
} from "@/lib/telegram";

/**
 * POST /api/alerts/daily
 * Kirim morning briefing harian ke Telegram.
 * Ambil top picks dari stock_scores hari ini.
 * Bisa dipanggil via cron job atau manual dari dashboard.
 */
export async function GET(request: Request) {
  return POST(request);
}

export async function POST(request: Request) {
  try {
    const today = new Date().toISOString().split("T")[0];
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    // ── 1. Ambil top picks dari DB ────────────────────────────────────────
    const { data: scores, error } = await supabase
      .from("stock_scores")
      .select(`
        opportunity_score,
        classification,
        technical_score,
        flow_score,
        fundamental_score,
        news_score,
        ai_summary,
        bull_case,
        bear_case,
        technical_data,
        risk_data,
        date,
        stocks ( ticker, name, sector )
      `)
      .eq("date", today)
      .not("classification", "in", '("AVOID","NEUTRAL")')
      .gte("opportunity_score", 60)
      .order("opportunity_score", { ascending: false })
      .limit(10);

    if (error) throw error;

    if (!scores || scores.length === 0) {
      return NextResponse.json({
        success: false,
        message: "Belum ada hasil scan hari ini. Jalankan scanner dulu.",
      });
    }

    // ── 2. Ambil market regime dari scan_status ───────────────────────────
    const { data: statusRow } = await supabase
      .from("scan_status")
      .select("message")
      .eq("id", 1)
      .single();

    const marketRegime = "MIXED"; // fallback, bisa di-extend
    const marketScore  = 50;

    // ── 3. Bentuk top picks array ─────────────────────────────────────────
    const topPicks: StockAlertData[] = scores.map((s: any) => {
      const stock = Array.isArray(s.stocks) ? s.stocks[0] : s.stocks;
      const risk  = s.risk_data ?? {};
      const tech  = s.technical_data ?? {};

      return {
        ticker:              stock?.ticker   ?? "???",
        name:                stock?.name     ?? "",
        sector:              stock?.sector   ?? "",
        opportunity_score:   Math.round(s.opportunity_score ?? 0),
        classification:      s.classification ?? "",
        technical_score:     Math.round(s.technical_score   ?? 0),
        flow_score:          Math.round(s.flow_score        ?? 0),
        fundamental_score:   Math.round(s.fundamental_score ?? 0),
        news_score:          Math.round(s.news_score        ?? 0),
        ai_summary:          s.ai_summary   ?? "",
        bull_case:           s.bull_case    ?? "",
        bear_case:           s.bear_case    ?? "",
        price:               tech.price,
        target_price:        risk.target_price,
        stop_loss:           risk.stop_loss,
        rr_ratio:            risk.rr_ratio,
        entry_timing_score:  tech.entry_timing_score,
        entry_timing_status: tech.entry_timing_status,
      };
    });

    // ── 4. Kirim morning briefing ─────────────────────────────────────────
    const report: DailyReportData = {
      date:           today,
      total_scanned:  scores.length,
      market_regime:  marketRegime,
      market_score:   marketScore,
      top_picks:      topPicks,
      summary:        statusRow?.message ?? "",
    };

    const briefingText = formatDailyBriefing(report, appUrl);
    const briefingSent = await sendTelegramNotification(briefingText);

    // ── 5. Kirim kartu detail untuk top 3 saham ───────────────────────────
    let detailSent = 0;
    for (const stock of topPicks.slice(0, 3)) {
      const cardText = formatStockAlert(stock, appUrl);
      const ok = await sendTelegramNotification(cardText);
      if (ok) detailSent++;
      // Jeda kecil agar tidak kena rate limit Telegram
      await new Promise((r) => setTimeout(r, 500));
    }

    return NextResponse.json({
      success: true,
      briefing_sent:   briefingSent,
      detail_cards:    detailSent,
      total_top_picks: topPicks.length,
      date:            today,
    });
  } catch (err: any) {
    console.error("Daily alert failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
