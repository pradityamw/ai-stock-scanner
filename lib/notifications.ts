/**
 * Telegram Notification System
 * ─────────────────────────────────────────────────────────────────────────
 * Mengirim alert ke Telegram Bot saat scan selesai atau ada sinyal kuat.
 *
 * Setup (1x):
 *   1. Buka Telegram → cari @BotFather → /newbot → copy token
 *   2. Kirim pesan ke bot kamu, lalu cek chat_id via:
 *      https://api.telegram.org/bot<TOKEN>/getUpdates
 *   3. Tambahkan ke .env.local:
 *      TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
 *      TELEGRAM_CHAT_ID=123456789
 */

const TELEGRAM_API = "https://api.telegram.org";

export interface ScanAlertPayload {
  totalCandidates:  number;
  intraday:         Array<{ ticker: string; name: string; score: number }>;
  swing:            Array<{ ticker: string; name: string; score: number }>;
  longterm:         Array<{ ticker: string; name: string; score: number }>;
  scanDurationSec:  number;
  marketRegime:     string;
}

/** Send a plain text message to Telegram */
export async function sendTelegramMessage(text: string): Promise<boolean> {
  const token  = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    console.warn("[Telegram] TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set in .env.local — skipping.");
    return false;
  }

  try {
    const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id:    chatId,
        text:       text,
        parse_mode: "HTML",
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("[Telegram] Send failed:", err);
      return false;
    }

    console.log("[Telegram] ✅ Alert sent successfully.");
    return true;
  } catch (err) {
    console.error("[Telegram] Network error:", err);
    return false;
  }
}

/** Format and send a scan-completion alert */
export async function sendScanCompletionAlert(payload: ScanAlertPayload): Promise<boolean> {
  const { totalCandidates, intraday, swing, longterm, scanDurationSec, marketRegime } = payload;

  const regimeEmoji =
    marketRegime === "BULLISH" ? "🟢" :
    marketRegime === "BEARISH" ? "🔴" : "🟡";

  const formatList = (
    arr: Array<{ ticker: string; name: string; score: number }>,
    max = 3
  ) => arr.slice(0, max)
    .map((s) => `  • <b>${s.ticker}</b> — ${s.name.substring(0, 20)} <i>(${s.score.toFixed(0)})</i>`)
    .join("\n") || "  —";

  const now     = new Date();
  const timeWIB = now.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour12: false });

  const totalSignals = intraday.length + swing.length + longterm.length;
  const strengthEmoji = totalSignals >= 5 ? "🔥" : totalSignals >= 3 ? "⚡" : "📊";

  const message = [
    `${strengthEmoji} <b>AI Stock Scanner — Scan Selesai</b>`,
    ``,
    `${regimeEmoji} Market: <b>${marketRegime}</b>`,
    `🕐 Waktu: ${timeWIB} WIB`,
    `⏱ Durasi: ${scanDurationSec}s`,
    `📈 Total kandidat: ${totalCandidates}`,
    ``,
    `<b>📌 INTRADAY (${intraday.length})</b>`,
    formatList(intraday),
    ``,
    `<b>📈 SWING (${swing.length})</b>`,
    formatList(swing),
    ``,
    `<b>📊 LONG-TERM (${longterm.length})</b>`,
    formatList(longterm),
    ``,
    `🔗 <i>Buka dashboard untuk detail lengkap</i>`,
  ].join("\n");

  return sendTelegramMessage(message);
}

/** Send a quick strong-signal alert for a single stock */
export async function sendStrongSignalAlert(
  ticker: string,
  name: string,
  classification: string,
  oppScore: number,
  aiSummary: string
): Promise<boolean> {
  const classEmoji =
    classification === "INTRADAY" ? "⚡" :
    classification === "SWING"    ? "📈" :
    classification === "LONGTERM" ? "📊" : "📌";

  const message = [
    `${classEmoji} <b>Strong Signal: ${ticker}</b>`,
    `${name}`,
    ``,
    `📊 Opportunity Score: <b>${oppScore.toFixed(1)}</b>`,
    `🏷 Klasifikasi: <b>${classification}</b>`,
    ``,
    `💡 ${aiSummary}`,
  ].join("\n");

  return sendTelegramMessage(message);
}

/** Test connection — returns true if configured correctly */
export async function testTelegramConnection(): Promise<{ ok: boolean; message: string }> {
  const token  = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return { ok: false, message: "TELEGRAM_BOT_TOKEN atau TELEGRAM_CHAT_ID belum diset di .env.local" };
  }

  const ok = await sendTelegramMessage(
    "✅ <b>AI Stock Scanner</b>\nKoneksi Telegram berhasil! Kamu akan menerima alert setiap kali scan selesai."
  );
  return ok
    ? { ok: true,  message: "Berhasil! Test message terkirim ke Telegram." }
    : { ok: false, message: "Gagal kirim ke Telegram. Cek token dan chat_id." };
}
