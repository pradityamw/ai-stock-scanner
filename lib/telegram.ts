// ============================================================
// Telegram Notification Integration
// Sends rich HTML-formatted stock alerts to your Telegram bot
// ============================================================

export interface StockAlertData {
  ticker: string;
  name: string;
  sector: string;
  opportunity_score: number;
  classification: string;
  entry_timing_score?: number;
  entry_timing_status?: string;
  technical_score: number;
  flow_score: number;
  fundamental_score: number;
  news_score: number;
  ai_summary?: string;
  bull_case?: string;
  bear_case?: string;
  price?: number;
  target_price?: number;
  stop_loss?: number;
  rr_ratio?: number;
  atr?: number;
}

export interface DailyReportData {
  date: string;
  total_scanned: number;
  market_regime: string;
  market_score: number;
  top_picks: StockAlertData[];
  summary?: string;
}

// ─────────────────────────────────────────
// Core send function
// ─────────────────────────────────────────
export async function sendTelegramNotification(text: string): Promise<boolean> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId   = process.env.TELEGRAM_CHAT_ID;

  if (!botToken || !chatId || botToken === "your-telegram-bot-token-here") {
    console.warn("⚠️  Telegram not configured. Log only:\n", text);
    return false;
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  try {
    const response = await fetch(url, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id:                  chatId,
        text:                     text,
        parse_mode:               "HTML",
        disable_web_page_preview: true
      })
    });

    if (response.ok) {
      console.info("✅ Telegram notification sent successfully.");
      return true;
    } else {
      const errorText = await response.text();
      console.error(`❌ Telegram Bot error: ${errorText}`);
      return false;
    }
  } catch (err) {
    console.error("❌ Failed to send Telegram message:", err);
    return false;
  }
}

// ─────────────────────────────────────────
// Helper: classification → emoji
// ─────────────────────────────────────────
function classificationEmoji(cls: string): string {
  const map: Record<string, string> = {
    "STRONG BUY":    "🚀",
    "BUY":           "✅",
    "SPECULATIVE":   "⚡",
    "WATCH":         "👁️",
    "NEUTRAL":       "➖",
    "AVOID":         "🚫",
    "EARLY ENTRY":   "🌱",
    "OPTIMAL ENTRY": "🎯",
    "WAIT PULLBACK": "⏳",
    "OVEREXTENDED":  "🔴"
  };
  return map[cls?.toUpperCase()] ?? "📊";
}

// ─────────────────────────────────────────
// Helper: score → bar
// ─────────────────────────────────────────
function scoreBar(score: number, total = 10): string {
  const filled = Math.round((score / 100) * total);
  return "█".repeat(filled) + "░".repeat(total - filled);
}

// ─────────────────────────────────────────
// Helper: market regime → emoji
// ─────────────────────────────────────────
function regimeEmoji(regime: string): string {
  const r = regime?.toUpperCase() ?? "";
  if (r.includes("BULL"))   return "📈 Bull Market";
  if (r.includes("BEAR"))   return "📉 Bear Market";
  if (r.includes("SIDEWAY")) return "↔️  Sideways";
  return "🌀 Mixed";
}

// ─────────────────────────────────────────
// Format: single stock alert card
// ─────────────────────────────────────────
export function formatStockAlert(stock: StockAlertData, appUrl = ""): string {
  const emoji  = classificationEmoji(stock.classification);
  const bar    = scoreBar(stock.opportunity_score);
  const link   = appUrl ? `\n🔗 <a href="${appUrl}/stocks/${stock.ticker}">Lihat Detail Lengkap →</a>` : "";
  const price  = stock.price       ? `Rp ${stock.price.toLocaleString("id-ID")}` : "–";
  const tp     = stock.target_price ? `Rp ${stock.target_price.toLocaleString("id-ID")}` : "–";
  const sl     = stock.stop_loss    ? `Rp ${stock.stop_loss.toLocaleString("id-ID")}` : "–";
  const rr     = stock.rr_ratio     ? `${stock.rr_ratio.toFixed(1)}x` : "–";

  const timingLine = stock.entry_timing_score !== undefined
    ? `\n⏱ <b>Entry Timing:</b> ${stock.entry_timing_score}/100 — ${stock.entry_timing_status ?? ""}`
    : "";

  const bullLine = stock.bull_case
    ? `\n\n🟢 <b>Bull Case:</b>\n${stock.bull_case.split("\n").slice(0, 2).map(b => `• ${b}`).join("\n")}`
    : "";

  const bearLine = stock.bear_case
    ? `\n🔴 <b>Bear Case:</b>\n${stock.bear_case.split("\n").slice(0, 1).map(b => `• ${b}`).join("\n")}`
    : "";

  return `${emoji} <b>${stock.ticker}</b> — ${stock.name}
📁 ${stock.sector}

🏆 <b>Opportunity Score: ${stock.opportunity_score}/100</b>
<code>${bar}</code>
📊 ${stock.classification}${timingLine}

<b>💰 Harga &amp; Target</b>
├ Harga:        ${price}
├ Target Price: ${tp}
├ Stop Loss:    ${sl}
└ Risk/Reward:  ${rr}

<b>📐 Skor Breakdown</b>
├ Technical:   ${stock.technical_score}/100
├ Flow:        ${stock.flow_score}/100
├ Fundamental: ${stock.fundamental_score}/100
└ News:        ${stock.news_score}/100
${bullLine}${bearLine}
${stock.ai_summary ? `\n💡 <i>${stock.ai_summary.slice(0, 200)}${stock.ai_summary.length > 200 ? "…" : ""}</i>` : ""}${link}`;
}

// ─────────────────────────────────────────
// Format: daily morning briefing
// ─────────────────────────────────────────
export function formatDailyBriefing(report: DailyReportData, appUrl = ""): string {
  const dateStr = new Date(report.date).toLocaleDateString("id-ID", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });

  const topList = report.top_picks
    .slice(0, 5)
    .map((s, i) => {
      const emoji = classificationEmoji(s.classification);
      const timing = s.entry_timing_status ? ` | ${s.entry_timing_status}` : "";
      return `${i + 1}. ${emoji} <b>${s.ticker}</b> — Score: <b>${s.opportunity_score}</b>${timing}`;
    })
    .join("\n");

  const dashLink = appUrl ? `\n\n🖥 <a href="${appUrl}">Buka Dashboard Lengkap →</a>` : "";

  return `🌅 <b>MORNING BRIEFING — ${dateStr.toUpperCase()}</b>
━━━━━━━━━━━━━━━━━━━━━━━━━

🏛 <b>Kondisi Pasar</b>
├ Regime:    ${regimeEmoji(report.market_regime)}
├ M-Score:   ${report.market_score}/100
└ Di-Scan:   ${report.total_scanned} saham

🎯 <b>TOP PICKS HARI INI</b>
${topList}

${report.summary ? `💬 <i>${report.summary}</i>` : ""}
━━━━━━━━━━━━━━━━━━━━━━━━━
⚡ Powered by AI Stock Scanner Indonesia${dashLink}`;
}

// ─────────────────────────────────────────
// Format: test message
// ─────────────────────────────────────────
export function formatTestMessage(): string {
  const now = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  return `✅ <b>AI Stock Scanner — Koneksi Telegram Berhasil!</b>

🤖 Bot Anda sudah terhubung dan siap mengirim notifikasi.

⏰ Waktu test: ${now} WIB

<b>Anda akan menerima:</b>
🌅 Morning Briefing (07:30 WIB) — Top picks harian
🚨 Alert Sinyal Kuat — Saat ada saham dengan score ≥ 80
📊 Update Pasar — Perubahan regime market

Selamat trading! 🚀`;
}

export default sendTelegramNotification;
