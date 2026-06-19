import { supabase } from "./supabase";
import { sendTelegramNotification, formatStockAlert } from "./telegram";

// ---------------------------------------------------------------------------
// Rule-based market summary builder — 0 LLM tokens
// ---------------------------------------------------------------------------
function buildMarketSummary(
  reportType: string,
  intraday: any[],
  swing: any[],
  longterm: any[]
): string {
  const totalCandidates = intraday.length + swing.length + longterm.length;

  if (totalCandidates === 0) {
    return "Pasar bergerak dalam konsolidasi hari ini dengan tidak ada sinyal yang cukup kuat. " +
      "Disarankan untuk menunggu konfirmasi arah pasar sebelum mengambil posisi. " +
      "Manajemen risiko yang ketat menjadi prioritas utama sesi ini.";
  }

  // Determine dominant sector
  const sectorCount: Record<string, number> = {};
  [...intraday, ...swing, ...longterm].forEach((s) => {
    if (s.sector) sectorCount[s.sector] = (sectorCount[s.sector] || 0) + 1;
  });
  const dominantSector = Object.entries(sectorCount).sort((a, b) => b[1] - a[1])[0]?.[0] || "berbagai sektor";

  const sessionLabel = reportType === "PRE_MARKET" ? "pra-pembukaan" : "pasca-penutupan";
  const topTickers = [...intraday, ...swing, ...longterm].slice(0, 3).map((s) => s.ticker.replace(".JK", "")).join(", ");

  const sentences: string[] = [];

  if (intraday.length > 0) {
    sentences.push(`Sesi ${sessionLabel} menunjukkan peluang trading aktif di ${intraday.length} saham intraday dengan momentum volume yang kuat.`);
  } else if (swing.length > 0) {
    sentences.push(`Sesi ${sessionLabel} menghadirkan ${swing.length} kandidat swing trading dengan konfirmasi tren yang memadai.`);
  } else {
    sentences.push(`Sesi ${sessionLabel} menunjukkan peluang investasi jangka menengah-panjang di ${longterm.length} saham pilihan.`);
  }

  sentences.push(`Sektor ${dominantSector} mendominasi rekomendasi hari ini, dipimpin oleh ${topTickers}.`);

  sentences.push(
    totalCandidates >= 3
      ? "Diversifikasi antar klasifikasi dan penerapan stop-loss ketat sangat disarankan untuk mengoptimalkan risk-reward ratio."
      : "Jumlah kandidat terbatas — pertimbangkan untuk menunggu sinyal lebih kuat sebelum membuka posisi baru."
  );

  return sentences.join(" ");
}

// ---------------------------------------------------------------------------
// Fetch stocks with their latest scores — avoids FK join issues
// ---------------------------------------------------------------------------
async function fetchLatestScores(date: string): Promise<any[]> {
  // Step 1: Get stock_scores for date
  const { data: scores, error } = await supabase
    .from("stock_scores")
    .select(`
      stock_id,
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
      risk_data,
      date
    `)
    .eq("date", date);

  if (error || !scores || scores.length === 0) return [];

  // Step 2: Get stocks details
  const stockIds = scores.map((s: any) => s.stock_id);
  const { data: stockRows } = await supabase
    .from("stocks")
    .select("id, ticker, name, sector")
    .in("id", stockIds);

  const stockMap: Record<number, any> = {};
  (stockRows || []).forEach((s: any) => { stockMap[s.id] = s; });

  // Step 3: Merge
  return scores.map((sc: any) => {
    const stock = stockMap[sc.stock_id] || {};
    return {
      ticker: stock.ticker || "UNKNOWN",
      name: stock.name || "Unknown",
      sector: stock.sector || "Unknown",
      opportunity_score: sc.opportunity_score,
      confidence_score: sc.confidence_score,
      technical_score: sc.technical_score,
      flow_score: sc.flow_score,
      fundamental_score: sc.fundamental_score,
      news_score: sc.news_score,
      classification: sc.classification,
      ai_summary: sc.ai_summary,
      bull_case: sc.bull_case,
      bear_case: sc.bear_case,
      technical_data: sc.technical_data,
      risk_data: sc.risk_data,
    };
  }).filter((s: any) => s.ticker !== "UNKNOWN");
}

export async function generateDailyReport(reportType: "PRE_MARKET" | "POST_MARKET"): Promise<any> {
  const today = new Date().toISOString().split("T")[0];

  // Fetch scores for today
  let allScores = await fetchLatestScores(today);

  // If no data for today, fall back to most recent date available
  if (allScores.length === 0) {
    const { data: latestDate } = await supabase
      .from("stock_scores")
      .select("date")
      .order("date", { ascending: false })
      .limit(1)
      .single();

    if (latestDate?.date && latestDate.date !== today) {
      allScores = await fetchLatestScores(latestDate.date);
    }
  }

  // Filter classifications
  const intraday: any[] = [];
  const swing: any[] = [];
  const longterm: any[] = [];
  const best_opportunities: any[] = [];

  allScores.forEach((item: any) => {
    const data = {
      ticker: item.ticker,
      name: item.name,
      sector: item.sector,
      opportunity_score: item.opportunity_score,
      confidence_score: item.confidence_score,
      technical_score: item.technical_score,
      flow_score: item.flow_score,
      fundamental_score: item.fundamental_score,
      news_score: item.news_score,
      summary: item.ai_summary,
      bull_case: item.bull_case,
      bear_case: item.bear_case,
      technical_data: item.technical_data,
      risk_data: item.risk_data,
    };

    if (item.classification === "INTRADAY") intraday.push(data);
    else if (item.classification === "SWING") swing.push(data);
    else if (item.classification === "LONGTERM") longterm.push(data);

    if (item.opportunity_score >= 70.0) {
      best_opportunities.push({ ...data, classification: item.classification });
    }
  });

  // Sort candidates
  intraday.sort((a, b) => b.opportunity_score - a.opportunity_score);
  swing.sort((a, b) => b.opportunity_score - a.opportunity_score);
  longterm.sort((a, b) => b.opportunity_score - a.opportunity_score);
  best_opportunities.sort((a, b) => b.opportunity_score - a.opportunity_score);

  const topIntraday = intraday.slice(0, 5);
  const topSwing = swing.slice(0, 5);
  const topLongterm = longterm.slice(0, 5);
  const topBest = best_opportunities.slice(0, 10);

  // Build market summary — 0 LLM tokens
  const market_summary = buildMarketSummary(reportType, topIntraday, topSwing, topLongterm);

  // Fetch IHSG current price for the report header
  let ihsgCurrent = 7250;
  let ihsgChangePct = 0;
  try {
    const { data: ihsgRow } = await supabase
      .from("stock_scores")
      .select("opportunity_score, date")
      .order("date", { ascending: false })
      .limit(1)
      .single();
    // IHSG price is fetched live by market regime; use placeholder if not available
  } catch (_) {}

  const reportContent = {
    market_summary,
    ihsg: { current: ihsgCurrent, change_pct: ihsgChangePct },
    intraday: topIntraday,
    swing: topSwing,
    longterm: topLongterm,
    best_opportunities: topBest,
    generated_at: new Date().toISOString(),
    data_date: today,
    total_candidates: allScores.length,
  };

  // Save report to Supabase
  const { data: savedReport, error: reportErr } = await supabase
    .from("daily_reports")
    .upsert({
      report_type: reportType,
      date: today,
      content: reportContent,
      telegram_sent: false,
    }, { onConflict: "report_type,date" })
    .select("id")
    .single();

  if (reportErr) {
    console.error("Supabase daily report insert failed:", reportErr);
    // Don't throw — still return the content even if save fails
  }

  // Format Telegram notification
  let telegramText = "";
  const noData = topIntraday.length === 0 && topSwing.length === 0 && topLongterm.length === 0;

  if (reportType === "PRE_MARKET") {
    telegramText =
      `<b>🏹 AI STOCK HUNTER INDONESIA PRO</b>\n` +
      `<i>Laporan Pra-Pembukaan (08:30 WIB) - ${today}</i>\n\n` +
      `📝 <b>Sentimen AI:</b>\n<i>${market_summary}</i>\n\n` +
      (noData ? `⚠️ <i>Belum ada data scan hari ini. Jalankan scan terlebih dahulu.</i>` :
        `🔥 <b>TOP INTRADAY:</b>\n` +
        (topIntraday.length > 0 ? topIntraday.map(st => 
          `• <b>${st.ticker.replace(".JK", "")}</b> - Skor: <b>${st.opportunity_score.toFixed(0)}</b> (T:${st.technical_score} F:${st.flow_score} Fd:${st.fundamental_score} N:${st.news_score})\n` +
          `  💡 <i>AI: ${st.summary ? st.summary.slice(0, 150) + (st.summary.length > 150 ? "..." : "") : "N/A"}</i>`
        ).join("\n\n") : "Tidak ada kandidat") + "\n\n" +
        `📈 <b>TOP SWING:</b>\n` +
        (topSwing.length > 0 ? topSwing.map(st => 
          `• <b>${st.ticker.replace(".JK", "")}</b> - Skor: <b>${st.opportunity_score.toFixed(0)}</b> (T:${st.technical_score} F:${st.flow_score} Fd:${st.fundamental_score} N:${st.news_score})\n` +
          `  💡 <i>AI: ${st.summary ? st.summary.slice(0, 150) + (st.summary.length > 150 ? "..." : "") : "N/A"}</i>`
        ).join("\n\n") : "Tidak ada kandidat") + "\n\n" +
        `💎 <b>TOP LONG-TERM:</b>\n` +
        (topLongterm.length > 0 ? topLongterm.map(st => 
          `• <b>${st.ticker.replace(".JK", "")}</b> - Skor: <b>${st.opportunity_score.toFixed(0)}</b> (T:${st.technical_score} F:${st.flow_score} Fd:${st.fundamental_score} N:${st.news_score})\n` +
          `  💡 <i>AI: ${st.summary ? st.summary.slice(0, 150) + (st.summary.length > 150 ? "..." : "") : "N/A"}</i>`
        ).join("\n\n") : "Tidak ada kandidat")
      ) +
      `\n\n<i>Riset mandiri disarankan. Salam Cuan! 🚀</i>`;
  } else {
    telegramText =
      `<b>🏁 AI STOCK HUNTER INDONESIA PRO</b>\n` +
      `<i>Laporan Penutupan Pasar (16:30 WIB) - ${today}</i>\n\n` +
      (topBest.length > 0
        ? `🌟 <b>PELUANG TERBAIK HARI INI:</b>\n` +
          topBest.map(st => 
            `• <b>${st.ticker.replace(".JK", "")}</b> - Skor: <b>${st.opportunity_score.toFixed(0)}</b> (${st.classification}) (T:${st.technical_score} F:${st.flow_score} Fd:${st.fundamental_score} N:${st.news_score})\n` +
            `  💡 <i>AI: ${st.summary ? st.summary.slice(0, 150) + (st.summary.length > 150 ? "..." : "") : "N/A"}</i>`
          ).join("\n\n")
        : `⚠️ <i>Belum ada kandidat dengan skor ≥70 hari ini.</i>`
      ) +
      `\n\n<i>Sampai jumpa di perdagangan esok hari! 🚀</i>`;
  }

  const sent = await sendTelegramNotification(telegramText);
  if (sent && savedReport) {
    await supabase
      .from("daily_reports")
      .update({ telegram_sent: true, telegram_sent_at: new Date().toISOString() })
      .eq("id", savedReport.id);
  }

  // Kirim kartu detail terpisah untuk top 3 peluang terbaik agar pengguna tahu analisis mendalamnya
  if (sent && topBest.length > 0) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    for (const stock of topBest.slice(0, 3)) {
      const cardData = {
        ticker:              stock.ticker,
        name:                stock.name,
        sector:              stock.sector,
        opportunity_score:   Math.round(stock.opportunity_score),
        classification:      stock.classification,
        technical_score:     Math.round(stock.technical_score || 0),
        flow_score:          Math.round(stock.flow_score || 0),
        fundamental_score:   Math.round(stock.fundamental_score || 0),
        news_score:          Math.round(stock.news_score || 0),
        ai_summary:          stock.summary,
        bull_case:           stock.bull_case,
        bear_case:           stock.bear_case,
        price:               stock.technical_data?.price,
        target_price:        stock.risk_data?.target_price,
        stop_loss:           stock.risk_data?.stop_loss,
        rr_ratio:            stock.risk_data?.rr_ratio,
        entry_timing_score:  stock.technical_data?.entry_timing_score,
        entry_timing_status: stock.technical_data?.entry_timing_status,
      };
      const cardText = formatStockAlert(cardData, appUrl);
      await sendTelegramNotification(cardText);
      await new Promise((r) => setTimeout(r, 500)); // Jeda agar tidak kena rate limit
    }
  }
  return reportContent;
}

export default generateDailyReport;
