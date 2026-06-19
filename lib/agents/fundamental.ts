import { askLLM } from "./llm";

export interface FundamentalResult {
  score: number;
  summary: string;
  metrics: {
    ticker: string;
    name: string;
    market_cap: string;
    roe: string;
    der: string;
    revenue_growth: string;
    profit_growth: string;
    pe_ratio: string;
    pb_ratio: string;
    earnings_quality: string;
    // ── New advanced metrics ──
    roic: string;               // Return on Invested Capital
    fcf_yield: string;          // Free Cash Flow Yield
    piotroski_score: number;    // 0–9 quality score
    piotroski_label: string;    // STRONG / MODERATE / WEAK
    score: number;
  };
}

export class FundamentalAnalystAgent {
  async analyze(
    ticker: string,
    name: string,
    info: any,
    financials: any,
    options?: { skipLLM?: boolean }
  ): Promise<FundamentalResult> {
    try {
      const pe_ratio  = info?.pe_ratio;
      const pb_ratio  = info?.pb_ratio;
      const market_cap = info?.market_cap;

      // ── Base metrics ──────────────────────────────────────────────────────
      let roe            = 10.0;
      let der            = 1.0;
      let revenue_growth = 5.0;
      let profit_growth  = 5.0;

      if (financials) {
        if (financials.revenueGrowth  !== undefined) revenue_growth = financials.revenueGrowth  * 100;
        if (financials.earningsGrowth !== undefined) profit_growth  = financials.earningsGrowth * 100;
        if (financials.returnOnEquity !== undefined) roe            = financials.returnOnEquity * 100;
        if (financials.debtToEquity   !== undefined) der            = financials.debtToEquity   / 100;
      }

      if (pb_ratio && pe_ratio && pe_ratio > 0) {
        roe = (pb_ratio / pe_ratio) * 100;
      }

      // ── Earnings Quality (CFO / Net Income) ───────────────────────────────
      let earningsQuality: number | null = null;
      if (financials?.cfo != null && financials?.netIncome != null && financials.netIncome !== 0) {
        earningsQuality = financials.cfo / financials.netIncome;
      }

      // ── ROIC: Operating Income / Invested Capital ─────────────────────────
      // Invested Capital = Total Assets - Current Liabilities - Cash
      // Using proxies from Yahoo Finance data
      let roic: number | null = null;
      try {
        const totalAssets        = financials?.totalAssets   ?? null;
        const currentLiabilities = financials?.currentLiabilities ?? null;
        const cash               = financials?.cash          ?? null;
        const operatingIncome    = financials?.operatingIncome ?? null;

        if (totalAssets && currentLiabilities && operatingIncome) {
          const investedCapital = totalAssets - (currentLiabilities ?? 0) - (cash ?? 0);
          if (investedCapital > 0) {
            roic = (operatingIncome / investedCapital) * 100;
          }
        }

        // Fallback: ROIC ≈ ROE × (Equity / Total Assets) if direct data not available
        if (roic === null && roe > 0 && pb_ratio && pe_ratio && pe_ratio > 0) {
          // Equity ratio approximation from PB and PE: equity/assets ≈ 1 / (1 + DER)
          const equityRatio = der > 0 ? 1 / (1 + der) : 0.5;
          roic = roe * equityRatio;
        }
      } catch (_) {}

      // ── FCF Yield: (CFO - CapEx) / Market Cap ────────────────────────────
      let fcf_yield: number | null = null;
      try {
        const cfo    = financials?.cfo    ?? null;
        const capex  = financials?.capex  ?? null; // negative in Yahoo
        const mCap   = market_cap         ?? null;

        if (cfo !== null && mCap && mCap > 0) {
          const fcf     = cfo - Math.abs(capex ?? 0);
          fcf_yield      = (fcf / mCap) * 100;
        }
      } catch (_) {}

      // ── Piotroski F-Score (simplified, 6-point using available Yahoo data) ─
      // Full 9-point requires 2 years of balance sheet — use 6 observable signals
      let piotroski = 0;
      const roa = financials?.returnOnAssets != null
        ? financials.returnOnAssets * 100
        : (roe / (1 + Math.max(der, 0.01))); // proxy: ROA ≈ ROE / (1 + DER)

      // 1. Profitability: ROA > 0
      if (roa > 0) piotroski++;
      // 2. Profitability: Operating Cash Flow > 0
      if ((financials?.cfo ?? 0) > 0) piotroski++;
      // 3. Quality: Accruals (CFO > Net Income)
      if (earningsQuality !== null && earningsQuality > 1.0) piotroski++;
      // 4. Leverage: DER < 1.0 (acceptable leverage)
      if (der < 1.0) piotroski++;
      // 5. Growth: Revenue growth positive
      if (revenue_growth > 0) piotroski++;
      // 6. Profitability: ROE > 10%
      if (roe > 10) piotroski++;
      // 7. Valuation: PB < 2.5 (not overvalued relative to book)
      if (pb_ratio && pb_ratio < 2.5) piotroski++;
      // 8. Profitability: Earnings growth positive
      if (profit_growth > 0) piotroski++;
      // 9. FCF positive (if available)
      if (fcf_yield !== null && fcf_yield > 0) piotroski++;

      const piotroski_label =
        piotroski >= 7 ? "STRONG" :
        piotroski >= 5 ? "MODERATE" :
        "WEAK";

      // ── Score ─────────────────────────────────────────────────────────────
      let score = 50.0;

      // ROE
      if (roe > 20)       score += 18;
      else if (roe > 15)  score += 12;
      else if (roe > 10)  score += 7;
      else if (roe > 5)   score += 3;
      else                score -= 10;

      // Revenue Growth
      if (revenue_growth > 20)      score += 15;
      else if (revenue_growth > 10) score += 10;
      else if (revenue_growth > 5)  score += 5;
      else if (revenue_growth > 0)  score += 2;
      else                          score -= 10;

      // DER
      if (der < 0.3)      score += 15;
      else if (der < 0.5) score += 10;
      else if (der < 1.0) score += 5;
      else if (der > 2.5) score -= 20;
      else if (der > 1.5) score -= 10;

      // Valuation
      if (pe_ratio) {
        if (pe_ratio > 5 && pe_ratio < 12) score += 12;
        else if (pe_ratio < 20) score += 6;
        else if (pe_ratio > 40) score -= 8;
      }
      if (pb_ratio) {
        if (pb_ratio < 1.0) score += 12;
        else if (pb_ratio < 2.0) score += 7;
        else if (pb_ratio > 5.0) score -= 8;
      }

      // Earnings quality
      if (earningsQuality !== null) {
        if (earningsQuality >= 1.2)      score += 12;
        else if (earningsQuality >= 0.8) score += 5;
        else if (earningsQuality < 0.3)  score -= 12;
      }

      // Piotroski bonus
      score += (piotroski - 4.5) * 2; // max ±9 points

      // ROIC bonus (above 15% is excellent)
      if (roic !== null) {
        if (roic > 20) score += 10;
        else if (roic > 15) score += 6;
        else if (roic > 10) score += 3;
        else if (roic < 5)  score -= 5;
      }

      // FCF Yield bonus
      if (fcf_yield !== null) {
        if (fcf_yield > 8)       score += 8;
        else if (fcf_yield > 4)  score += 4;
        else if (fcf_yield < 0)  score -= 8;
      }

      score = Math.max(0, Math.min(100, score));

      const metrics = {
        ticker,
        name,
        market_cap:     market_cap ? `Rp ${(market_cap / 1e12).toFixed(2)} T` : "Unknown",
        roe:            `${roe.toFixed(2)}%`,
        der:            `${der.toFixed(2)}x`,
        revenue_growth: `${revenue_growth.toFixed(2)}%`,
        profit_growth:  `${profit_growth.toFixed(2)}%`,
        pe_ratio:       pe_ratio ? `${pe_ratio.toFixed(2)}x` : "N/A",
        pb_ratio:       pb_ratio ? `${pb_ratio.toFixed(2)}x` : "N/A",
        earnings_quality: earningsQuality !== null ? `${earningsQuality.toFixed(2)}x` : "N/A",
        roic:           roic !== null ? `${roic.toFixed(2)}%` : "N/A",
        fcf_yield:      fcf_yield !== null ? `${fcf_yield.toFixed(2)}%` : "N/A",
        piotroski_score: piotroski,
        piotroski_label,
        score,
      };

      let summary = "";
      if (options?.skipLLM) {
        summary = "Pending integrated analysis...";
      } else {
        try {
          const systemPrompt =
            "Analis fundamental saham IDX. Tulis 1-2 kalimat analisis singkat Bahasa Indonesia. Tanpa markdown.";
          const userPrompt =
            `${ticker} ROE:${metrics.roe} DER:${metrics.der} PER:${metrics.pe_ratio} PBV:${metrics.pb_ratio} ` +
            `RevGrowth:${metrics.revenue_growth} ROIC:${metrics.roic} FCFYield:${metrics.fcf_yield} ` +
            `Piotroski:${piotroski}/9(${piotroski_label})`;
          summary = await askLLM(systemPrompt, userPrompt);
        } catch (err) {
          summary = this._getFallbackSummary(metrics);
        }
      }

      return {
        score: Math.round(score * 100) / 100,
        summary,
        metrics,
      };
    } catch (e: any) {
      console.error(`Error in fundamental analysis: ${e}`);
      return {
        score: 50.0,
        summary: "Fundamental analysis failed due to missing financial statement data.",
        metrics: {
          ticker, name,
          market_cap: "N/A", roe: "10.0%", der: "1.0x",
          revenue_growth: "5.0%", profit_growth: "5.0%",
          pe_ratio: "N/A", pb_ratio: "N/A",
          earnings_quality: "N/A",
          roic: "N/A", fcf_yield: "N/A",
          piotroski_score: 4, piotroski_label: "MODERATE",
          score: 50,
        },
      };
    }
  }

  private _getFallbackSummary(metrics: any): string {
    const roeVal  = parseFloat(metrics.roe);
    const derVal  = parseFloat(metrics.der);
    const health  = derVal < 1.0 ? "sehat" : "cukup leverage";
    const profit  = roeVal > 12.0 ? "bagus" : "moderat";
    const pScore  = metrics.piotroski_score;
    return (
      `Fundamental ${metrics.ticker} tergolong ${profit} (ROE ${metrics.roe}, ` +
      `DER ${metrics.der}, ROIC ${metrics.roic}). ` +
      `Piotroski F-Score ${pScore}/9 (${metrics.piotroski_label}) — ` +
      `kondisi finansial ${health}. PER ${metrics.pe_ratio}, FCF Yield ${metrics.fcf_yield}.`
    );
  }
}
