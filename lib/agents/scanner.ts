import yahooFinance from "../yahoo";
import { IDX_STOCK_UNIVERSE } from "../market_universe";

export interface ScanResult {
  ticker: string;
  name: string;
  sector: string;
  current_price: number;
  change_pct: number;
  volume: number;
  relative_volume: number;
  momentum_score: number;
  scan_score: number;
  breakout: boolean;
  volume_spike: boolean;
  liquidity_grade: "A" | "B" | "C" | "D";
  avg_daily_value: number;
  // Raw history to pass to other agents
  prices: number[];
  highs: number[];
  lows: number[];
  volumes: number[];
}

// ---------------------------------------------------------------------------
// Retry helper — 2 attempts with 1.5s delay for Yahoo Finance resilience
// ---------------------------------------------------------------------------
async function withRetry<T>(fn: () => Promise<T>, retries = 2, delayMs = 1500): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

// ---------------------------------------------------------------------------
// Liquidity grading — IDR-based daily transaction value
// ---------------------------------------------------------------------------
function getLiquidityGrade(avgDailyValue: number, price: number): "A" | "B" | "C" | "D" {
  // Reject penny stocks (price < Rp 50)
  if (price < 50) return "D";
  // Grade by avg daily transaction value (IDR)
  if (avgDailyValue >= 50_000_000_000) return "A";   // ≥ Rp 50B — Blue chip
  if (avgDailyValue >= 10_000_000_000) return "B";   // ≥ Rp 10B — Liquid mid-cap
  if (avgDailyValue >=  2_000_000_000) return "C";   // ≥ Rp 2B  — Acceptable
  return "D";                                         // < Rp 2B  — Illiquid/gorengan
}

export class MarketScannerAgent {
  /**
   * Scans all IDX stocks using rule-based filters.
   * Applies liquidity gate (min Rp 2B/day, price ≥ Rp 50) to exclude gorengan.
   * Retries Yahoo Finance up to 2× per ticker on timeout.
   * Returns Top 30 candidates sorted by scan score.
   */
  async scanAllStocks(
    progressCallback?: (pct: number, msg: string) => Promise<void> | void
  ): Promise<ScanResult[]> {
    const stocks = IDX_STOCK_UNIVERSE;
    const total = stocks.length;
    const results: ScanResult[] = [];

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 300); // 300 days of history to support EMA200 and Weekly indicators

    // Smaller chunks (6 instead of 10) to reduce Yahoo Finance rate limit risk
    const chunkSize = 6;

    for (let i = 0; i < total; i += chunkSize) {
      const chunk = stocks.slice(i, i + chunkSize);

      if (progressCallback) {
        const pct = Math.round((i / total) * 80); // Reserve 20% for analysis phase
        await progressCallback(pct, `Scanning ${i + 1}–${Math.min(i + chunkSize, total)} / ${total}...`);
      }

      const promises = chunk.map(async (stock) => {
        try {
          const endDate = new Date();

          // Retry up to 2× for resilience against Yahoo Finance timeouts
          const history = await withRetry(() =>
            yahooFinance.historical(stock.ticker, {
              period1: startDate.toISOString().split("T")[0],
              period2: endDate.toISOString().split("T")[0],
              interval: "1d",
            })
          ) as any[];

          if (!history || history.length < 20) return null;

          const prices  = history.map((h: any) => h.close).filter((v: any): v is number => typeof v === "number");
          const highs   = history.map((h: any) => h.high).filter((v: any): v is number => typeof v === "number");
          const lows    = history.map((h: any) => h.low).filter((v: any): v is number => typeof v === "number");
          const volumes = history.map((h: any) => h.volume).filter((v: any): v is number => typeof v === "number");

          if (prices.length < 20) return null;

          const latestClose = prices[prices.length - 1];
          const prevClose   = prices[prices.length - 2];
          const price_change_pct = ((latestClose - prevClose) / prevClose) * 100;

          // ── Liquidity Gate ──────────────────────────────────────────────
          const valSlice = prices.slice(-20).map((p: number, idx: number) => p * (volumes.slice(-20)[idx] ?? 0));
          const avg_daily_value = valSlice.reduce((a: number, b: number) => a + b, 0) / (valSlice.length || 1);
          const liquidity_grade = getLiquidityGrade(avg_daily_value, latestClose);

          // Skip illiquid / penny stocks immediately
          if (liquidity_grade === "D") return null;

          // ── Volume metrics ──────────────────────────────────────────────
          const volSlice       = volumes.slice(-21, -1);
          const avg_volume_20d = volSlice.reduce((a: number, b: number) => a + b, 0) / (volSlice.length || 1);
          const volume_today   = volumes[volumes.length - 1];
          const relative_volume = avg_volume_20d > 0 ? volume_today / avg_volume_20d : 1.0;
          const volume_spike    = relative_volume > 2.0;

          // ── Momentum (weighted 1d / 5d / 20d) ──────────────────────────
          const ret_1d  = price_change_pct;
          const ret_5d  = prices.length >= 6  ? ((latestClose - prices[prices.length - 6])  / prices[prices.length - 6])  * 100 : 0;
          const ret_20d = prices.length >= 21 ? ((latestClose - prices[prices.length - 21]) / prices[prices.length - 21]) * 100 : 0;
          const momentum_score = (ret_1d * 0.5) + (ret_5d * 0.3) + (ret_20d * 0.2);

          // ── Breakout: close above 60-day resistance + volume confirm ────
          const srLookback    = Math.min(60, highs.length);
          const highSlice     = highs.slice(-srLookback, -2);
          const resistance_60d = highSlice.length > 0 ? Math.max(...highSlice) : latestClose;
          const breakout       = latestClose > resistance_60d && relative_volume > 1.5;

          // ── Scan Score (0–100) ──────────────────────────────────────────
          let scan_score = 0;
          scan_score += Math.min(Math.max(ret_1d * 5, 0), 25);        // max 25 — 1-day return
          scan_score += Math.min(relative_volume * 8, 25);             // max 25 — volume spike
          scan_score += Math.min(Math.max(momentum_score * 2, 0), 20); // max 20 — momentum
          if (breakout)      scan_score += 15;                         // breakout bonus
          if (volume_spike)  scan_score += 10;                         // volume spike bonus
          // Liquidity bonus: more liquid = slightly prioritized
          if (liquidity_grade === "A") scan_score += 5;
          else if (liquidity_grade === "B") scan_score += 2;

          return {
            ticker: stock.ticker,
            name:   stock.name,
            sector: stock.sector,
            current_price: latestClose,
            change_pct:    price_change_pct,
            volume:        volume_today,
            relative_volume,
            momentum_score,
            scan_score,
            breakout,
            volume_spike,
            liquidity_grade,
            avg_daily_value,
            prices,
            highs,
            lows,
            volumes,
          } as ScanResult;

        } catch (err) {
          // Silently skip — already retried 2× in withRetry
          return null;
        }
      });

      const chunkResults = await Promise.all(promises);
      chunkResults.forEach((res) => { if (res) results.push(res); });
    }

    if (progressCallback) await progressCallback(80, "Pre-scan complete. Sorting candidates...");

    // Sort by score, return top 30 (filtered = higher quality)
    results.sort((a, b) => b.scan_score - a.scan_score);
    return results.slice(0, 30);
  }
}

export default MarketScannerAgent;
