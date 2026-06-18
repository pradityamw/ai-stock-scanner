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
    score: number;
  };
}

export class FundamentalAnalystAgent {
  async analyze(ticker: string, name: string, info: any, financials: any, options?: { skipLLM?: boolean }): Promise<FundamentalResult> {
    try {
      const pe_ratio = info?.pe_ratio;
      const pb_ratio = info?.pb_ratio;
      const market_cap = info?.market_cap;

      // Simple defaults
      let roe = 10.0;
      let der = 1.0;
      let revenue_growth = 5.0;
      let profit_growth = 5.0;

      // Extract details from financials
      if (financials) {
        if (financials.revenueGrowth !== undefined) revenue_growth = financials.revenueGrowth * 100;
        if (financials.earningsGrowth !== undefined) profit_growth = financials.earningsGrowth * 100;
        if (financials.returnOnEquity !== undefined) roe = financials.returnOnEquity * 100;
        if (financials.debtToEquity !== undefined) der = financials.debtToEquity / 100; // yfinance stores as % (e.g. 80.0)
      }

      // Check if info has pb/pe and refine ROE estimate
      if (pb_ratio && pe_ratio && pe_ratio > 0) {
        roe = (pb_ratio / pe_ratio) * 100;
      }

      // Earnings Quality (CFO / NI)
      let earningsQuality: number | null = null;
      if (financials && financials.cfo != null && financials.netIncome != null && financials.netIncome !== 0) {
        earningsQuality = financials.cfo / financials.netIncome;
      }

      // Score
      let score = 50.0;

      // ROE
      if (roe > 15.0) score += 15;
      else if (roe > 10.0) score += 10;
      else if (roe > 5.0) score += 5;
      else score -= 10;

      // Growth
      if (revenue_growth > 15.0) score += 15;
      else if (revenue_growth > 8.0) score += 10;
      else if (revenue_growth > 0) score += 5;
      else score -= 10;

      // DER
      if (der < 0.5) score += 15;
      else if (der < 1.0) score += 10;
      else if (der > 2.0) score -= 15;

      // Valuation
      if (pe_ratio) {
        if (pe_ratio > 5 && pe_ratio < 15) score += 10;
        else if (pe_ratio > 25) score -= 5;
      }
      if (pb_ratio) {
        if (pb_ratio < 1.5) score += 10;
        else if (pb_ratio > 4.0) score -= 5;
      }

      // Earnings Quality modifier
      if (earningsQuality !== null) {
        if (earningsQuality >= 1.0) score += 10;
        else if (earningsQuality < 0.5) score -= 10;
      }

      score = Math.max(0, Math.min(100, score));

      const metrics = {
        ticker,
        name,
        market_cap: market_cap ? `Rp ${market_cap.toLocaleString("id-ID")}` : "Unknown",
        roe: `${roe.toFixed(2)}%`,
        der: `${der.toFixed(2)}x`,
        revenue_growth: `${revenue_growth.toFixed(2)}%`,
        profit_growth: `${profit_growth.toFixed(2)}%`,
        pe_ratio: pe_ratio ? `${pe_ratio.toFixed(2)}x` : "N/A",
        pb_ratio: pb_ratio ? `${pb_ratio.toFixed(2)}x` : "N/A",
        earnings_quality: earningsQuality !== null ? `${earningsQuality.toFixed(2)}x` : "N/A",
        score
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
            `RevGrowth:${metrics.revenue_growth} ProfitGrowth:${metrics.profit_growth}`;
          summary = await askLLM(systemPrompt, userPrompt);
        } catch (err) {
          summary = this._getFallbackSummary(metrics);
        }
      }

      return {
        score: Math.round(score * 100) / 100,
        summary,
        metrics
      };

    } catch (e: any) {
      console.error(`Error in fundamental analysis: ${e}`);
      return {
        score: 50.0,
        summary: "Fundamental analysis failed due to missing financial statement data.",
        metrics: {
          ticker, name, market_cap: "N/A", roe: "10.0%", der: "1.0x",
          revenue_growth: "5.0%", profit_growth: "5.0%", pe_ratio: "N/A", pb_ratio: "N/A", score: 50
        }
      };
    }
  }

  private _getFallbackSummary(metrics: any): string {
    const ticker = metrics.ticker;
    const roeVal = parseFloat(metrics.roe);
    const derVal = parseFloat(metrics.der);

    const health = derVal < 1.0 ? "sehat" : "cukup leverage";
    const profitability = roeVal > 12.0 ? "bagus" : "moderat";

    return (
      `Kondisi fundamental ${ticker} tergolong ${profitability} dengan tingkat ROE ${metrics.roe} ` +
      `dan rasio utang (DER) ${metrics.der} yang menunjukkan kondisi finansial yang ${health}. ` +
      `Dengan valuasi PER ${metrics.pe_ratio} dan PBV ${metrics.pb_ratio}, saham ini layak dipertimbangkan.`
    );
  }
}
