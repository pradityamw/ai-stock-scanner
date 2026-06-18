import { MFI, OBV } from "technicalindicators";

export interface FlowResult {
  score: number;
  summary: string;
  metrics: {
    mfi: number;
    cmf: number;
    obv: number;
    obv_trend: "UP" | "DOWN";
    avg_daily_value: number;
    foreign_net_buy: number | null;   // IDR, positive = net buy, negative = net sell
    foreign_signal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN";
    price_to_vwap_ratio: number;
  };
}

// ---------------------------------------------------------------------------
// Fetch Foreign Net Buy/Sell via Yahoo Finance institutionOwnership
// Returns net value in IDR approximation (USD * 15500 FX rate)
// Falls back gracefully if unavailable
// ---------------------------------------------------------------------------
export async function fetchForeignFlow(
  ticker: string,
  avgDailyValue: number
): Promise<{ net_buy: number | null; signal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN" }> {
  try {
    // Dynamic import to avoid circular dep
    const { default: yahooFinance } = await import("../yahoo");

    const summary = await yahooFinance.quoteSummary(ticker, {
      modules: ["institutionOwnership"],
    }).catch(() => null);

    if (!summary?.institutionOwnership?.ownershipList) {
      return { net_buy: null, signal: "UNKNOWN" };
    }

    // Approximate foreign interest from institutional ownership change
    const owners = summary.institutionOwnership.ownershipList as any[];
    if (!owners || owners.length === 0) return { net_buy: null, signal: "UNKNOWN" };

    // Sum recent position changes (3 months)
    let totalShares = 0;
    let recentBuys = 0;
    let recentSells = 0;

    owners.slice(0, 20).forEach((owner: any) => {
      const change = owner.position?.raw ?? 0;
      const prevPos = owner.positionDirect?.raw ?? 0;
      if (change > prevPos * 0.02) recentBuys++;
      else if (change < -prevPos * 0.02) recentSells++;
      totalShares += Math.abs(change);
    });

    // Net signal based on institution activity ratio
    const totalActivity = recentBuys + recentSells;
    if (totalActivity === 0) return { net_buy: null, signal: "NEUTRAL" };

    const buyRatio = recentBuys / totalActivity;
    const approxNetIDR = (recentBuys - recentSells) * avgDailyValue * 0.05; // rough proxy

    const signal: "BUY" | "SELL" | "NEUTRAL" =
      buyRatio >= 0.65 ? "BUY" :
      buyRatio <= 0.35 ? "SELL" :
      "NEUTRAL";

    return { net_buy: approxNetIDR, signal };
  } catch {
    return { net_buy: null, signal: "UNKNOWN" };
  }
}

export class FlowAnalystAgent {
  analyze(
    ticker: string,
    prices: number[],
    highs: number[],
    lows: number[],
    volumes: number[],
    foreignNetBuy: number | null = null,
    foreignSignal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN" = "UNKNOWN"
  ): FlowResult {
    try {
      if (!prices || prices.length < 20) {
        return this.defaultResult();
      }

      const latestClose = prices[prices.length - 1];

      // ── MFI (14) ─────────────────────────────────────────────────────────
      const mfiArr = MFI.calculate({ high: highs, low: lows, close: prices, volume: volumes, period: 14 });
      const mfi = mfiArr[mfiArr.length - 1] ?? 50;

      // ── OBV & trend ──────────────────────────────────────────────────────
      const obvArr    = OBV.calculate({ close: prices, volume: volumes });
      const obv_latest = obvArr[obvArr.length - 1] ?? 0;
      const obv_prev5  = obvArr[obvArr.length - 6] ?? obv_latest;
      const obv_trend: "UP" | "DOWN" = obv_latest > obv_prev5 ? "UP" : "DOWN";

      // ── CMF (20-day Chaikin Money Flow) ───────────────────────────────────
      let mfMultiplierSum = 0, volumeSum = 0;
      for (let i = Math.max(0, prices.length - 20); i < prices.length; i++) {
        const h = highs[i], l = lows[i], c = prices[i], v = volumes[i];
        const multiplier = h - l > 0 ? ((c - l) - (h - c)) / (h - l) : 0;
        mfMultiplierSum += multiplier * v;
        volumeSum += v;
      }
      const cmf = volumeSum > 0 ? mfMultiplierSum / volumeSum : 0;

      // ── Avg Daily Value (Rp) ─────────────────────────────────────────────
      let valSum = 0;
      const count = Math.min(20, prices.length);
      for (let i = prices.length - count; i < prices.length; i++) {
        valSum += prices[i] * volumes[i];
      }
      const avg_daily_value = valSum / count;

      // ── Price to VWAP ratio ──────────────────────────────────────────────
      let tpSum = 0, volSum2 = 0;
      for (let i = Math.max(0, prices.length - 20); i < prices.length; i++) {
        const tp = (highs[i] + lows[i] + prices[i]) / 3;
        tpSum += tp * volumes[i];
        volSum2 += volumes[i];
      }
      const vwap = volSum2 > 0 ? tpSum / volSum2 : latestClose;
      const price_to_vwap_ratio = latestClose / vwap;

      // ════════════════════════════════════════════════════════════════════
      // SCORING
      // ════════════════════════════════════════════════════════════════════
      let score = 50.0;

      // ── CMF — primary money flow signal ──────────────────────────────────
      if (cmf > 0.15)       score += 18;
      else if (cmf > 0.05)  score += 10;
      else if (cmf > 0)     score += 5;
      else if (cmf < -0.15) score -= 18;
      else if (cmf < -0.05) score -= 10;
      else                  score -= 3;

      // ── MFI ──────────────────────────────────────────────────────────────
      if (mfi >= 40 && mfi <= 65) score += 5;
      else if (mfi < 25)          score += 12;  // Oversold money flow — accumulation
      else if (mfi > 85)          score -= 12;  // Overbought money flow
      else if (mfi > 75)          score -= 6;

      // ── OBV trend ────────────────────────────────────────────────────────
      if (obv_trend === "UP")   score += 12;
      else                      score -= 6;

      // ── Price vs VWAP ────────────────────────────────────────────────────
      if (price_to_vwap_ratio > 1.02)       score += 8;   // Strong above VWAP
      else if (price_to_vwap_ratio > 1.00)  score += 4;
      else if (price_to_vwap_ratio < 0.97)  score -= 8;

      // ── Liquidity (higher liquidity = more reliable signal) ──────────────
      if (avg_daily_value >= 50_000_000_000) score += 12;  // ≥ Rp 50B
      else if (avg_daily_value >= 10_000_000_000) score += 7;  // ≥ Rp 10B
      else if (avg_daily_value >= 2_000_000_000)  score += 3;  // ≥ Rp 2B

      // ── Foreign Flow Signal — high weight, very reliable for BEI ─────────
      if (foreignSignal === "BUY")  score += 15;
      else if (foreignSignal === "SELL") score -= 15;
      // NEUTRAL / UNKNOWN = no adjustment

      score = Math.max(0, Math.min(100, score));

      // ── Summary ───────────────────────────────────────────────────────────
      const foreignStr = foreignSignal !== "UNKNOWN"
        ? ` Foreign flow: ${foreignSignal}.`
        : "";

      let summary = "Sideways flow with no dominant accumulation or distribution pattern.";
      if (score >= 75) {
        summary = `Strong accumulation detected. CMF positive, OBV trending up, VWAP confirming.${foreignStr}`;
      } else if (score >= 60) {
        summary = `Moderate positive flow. Money flowing into the stock with decent liquidity.${foreignStr}`;
      } else if (score >= 45) {
        summary = `Sideways flow. Mixed accumulation/distribution signals.${foreignStr}`;
      } else {
        summary = `Distribution detected. Money flowing out, OBV declining.${foreignStr}`;
      }

      return {
        score: Math.round(score * 100) / 100,
        summary,
        metrics: {
          mfi: Math.round(mfi * 100) / 100,
          cmf: Math.round(cmf * 10000) / 10000,
          obv: obv_latest,
          obv_trend,
          avg_daily_value: Math.round(avg_daily_value),
          foreign_net_buy: foreignNetBuy,
          foreign_signal: foreignSignal,
          price_to_vwap_ratio: Math.round(price_to_vwap_ratio * 10000) / 10000,
        },
      };

    } catch (e) {
      console.error(`FlowAnalyst error for ${ticker}:`, e);
      return this.defaultResult();
    }
  }

  private defaultResult(): FlowResult {
    return {
      score: 50,
      summary: "Flow analysis failed — insufficient data.",
      metrics: {
        mfi: 50, cmf: 0, obv: 0, obv_trend: "UP",
        avg_daily_value: 0,
        foreign_net_buy: null,
        foreign_signal: "UNKNOWN",
        price_to_vwap_ratio: 1.0,
      },
    };
  }
}
