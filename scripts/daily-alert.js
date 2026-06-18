#!/usr/bin/env node
/**
 * ============================================================
 * AI Stock Scanner — Daily Alert Script
 * ============================================================
 * Jalankan script ini setiap pagi untuk:
 *   1. Trigger scanner pipeline
 *   2. Tunggu scan selesai (polling status)
 *   3. Kirim morning briefing ke Telegram
 *
 * Setup Windows Task Scheduler:
 *   - Program: node
 *   - Arguments: scripts/daily-alert.js
 *   - Start In: D:\ai-stock-scanner
 *   - Trigger: Setiap hari jam 07:30
 *
 * Atau jalankan manual:
 *   node scripts/daily-alert.js
 * ============================================================
 */

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const MAX_WAIT_MS = 15 * 60 * 1000; // 15 menit max tunggu scan
const POLL_INTERVAL_MS = 15 * 1000;  // cek setiap 15 detik

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, options);
  const text = await res.text();
  try {
    return { ok: res.ok, status: res.status, data: JSON.parse(text) };
  } catch {
    return { ok: res.ok, status: res.status, data: text };
  }
}

async function triggerScanner() {
  console.log("📡 [1/3] Memulai pipeline scanner...");
  const { ok, data } = await fetchJSON(`${APP_URL}/api/scanner/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({})
  });
  if (!ok) {
    throw new Error(`Scanner trigger gagal: ${JSON.stringify(data)}`);
  }
  console.log("   ✅ Scanner dimulai:", data.message || "OK");
}

async function waitForScanComplete() {
  console.log("⏳ [2/3] Menunggu scan selesai...");
  const start = Date.now();

  while (Date.now() - start < MAX_WAIT_MS) {
    await sleep(POLL_INTERVAL_MS);

    const { ok, data } = await fetchJSON(`${APP_URL}/api/scanner/status`);
    if (!ok) {
      console.warn("   ⚠️  Tidak bisa cek status, lanjut tunggu...");
      continue;
    }

    const progress = data?.progress ?? 0;
    const message  = data?.message  ?? "...";
    const running  = data?.is_running ?? true;

    console.log(`   🔄 Progress: ${progress}% — ${message}`);

    if (!running && progress >= 100) {
      console.log("   ✅ Scan selesai!");
      return true;
    }

    if (!running && progress === 0 && message?.startsWith("Failed")) {
      throw new Error(`Scanner gagal: ${message}`);
    }
  }

  console.warn("   ⚠️  Timeout menunggu scan. Lanjut kirim alert dengan data terakhir...");
  return false;
}

async function sendDailyAlert() {
  console.log("📨 [3/3] Mengirim morning briefing ke Telegram...");
  const { ok, data } = await fetchJSON(`${APP_URL}/api/alerts/daily`, {
    method: "POST",
    headers: { "Content-Type": "application/json" }
  });

  if (!ok) {
    throw new Error(`Alert gagal: ${JSON.stringify(data)}`);
  }

  if (data.success) {
    console.log(`   ✅ Briefing terkirim!`);
    console.log(`   📊 Top picks: ${data.total_top_picks}`);
    console.log(`   📋 Kartu detail: ${data.detail_cards}`);
  } else {
    console.warn(`   ⚠️  Alert: ${data.message || data.error}`);
  }

  return data;
}

async function main() {
  const now = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  console.log("=".repeat(55));
  console.log(`🌅 AI Stock Scanner — Daily Run: ${now} WIB`);
  console.log("=".repeat(55));

  try {
    await triggerScanner();
    await waitForScanComplete();
    const result = await sendDailyAlert();

    console.log("\n" + "=".repeat(55));
    console.log("✅ SELESAI — Daily alert berhasil dikirim!");
    console.log("=".repeat(55));
    process.exit(0);
  } catch (err) {
    console.error("\n❌ ERROR:", err.message);
    console.log("=".repeat(55));
    process.exit(1);
  }
}

main();
