export interface RiskResult {
  score: number;
  summary: string;
  metrics: {
    volatility_annualized_pct: number;
    max_drawdown_pct: number;
    average_spread_pct: number;
    average_volume: number;
    // ── New advanced risk metrics ──
    beta: number | null;               // Correlation-based beta vs IHSG
    sharpe_ratio: number | null;       // (annualised return - Rf) / annualised vol
    sortino_ratio: number | null;      // (annualised return - Rf) / downside deviation
    var_95_pct: number | null;         // 1-day 95% Value-at-Risk (%)
    downside_deviation_pct: number;    // Annualised downside-only std dev
    calmar_ratio: number | null;       // Annualised return / max drawdown
  };
}

// ── IDR risk-free rate proxy: avg BI Rate ≈ 6% p.a. → daily ≈ 0.0238% ────
const RISK_FREE_DAILY = 0.06 / 252;

function calcAnnualisedReturn(prices: number[]): number {
  if (prices.length < 2) return 0;
  const total = (prices[prices.length - 1] - prices[0]) / prices[0];
  const years = prices.length / 252;
  return years > 0 ? (Math.pow(1 + total, 1 / years) - 1) * 100 : total * 100;
}

export class RiskAnalystAgent {
  analyze(
    ticker: string,
    prices: number[],
    highs: number[],
    lows: number[],
    volumes: number[],
    ihsgPrices?: number[] // optional — needed for Beta calculation
  ): RiskResult {
    try {
      if (!prices || prices.length < 10) {
        return this._defaultResult();
      }

      // ── Daily returns ─────────────────────────────────────────────────────
      const returns: number[] = [];
      for (let i = 1; i < prices.length; i++) {
        returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
      }

      const mean     = returns.reduce((a, b) => a + b, 0) / returns.length;
      const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
      const daily_vol = Math.sqrt(variance);
      const ann_vol   = daily_vol * Math.sqrt(252) * 100;

      // ── Max Drawdown ──────────────────────────────────────────────────────
      let peak = prices[0];
      let maxDrawdown = 0;
      for (const p of prices) {
        if (p > peak) peak = p;
        const dd = (p - peak) / peak;
        if (dd < maxDrawdown) maxDrawdown = dd;
      }
      const max_drawdown_pct = maxDrawdown * 100;

      // ── Average Spread ────────────────────────────────────────────────────
      let spreadSum = 0;
      for (let i = 0; i < prices.length; i++) {
        spreadSum += (highs[i] - lows[i]) / prices[i];
      }
      const avg_spread  = (spreadSum / prices.length) * 100;
      const avg_volume  = volumes.reduce((a, b) => a + b, 0) / volumes.length;

      // ── Sharpe Ratio ──────────────────────────────────────────────────────
      let sharpe_ratio: number | null = null;
      if (ann_vol > 0) {
        const excess_return_daily = mean - RISK_FREE_DAILY;
        sharpe_ratio = Math.round(((excess_return_daily * Math.sqrt(252)) / daily_vol) * 100) / 100;
      }

      // ── Sortino Ratio ─────────────────────────────────────────────────────
      const downReturns = returns.filter((r) => r < RISK_FREE_DAILY);
      const downsideVariance = downReturns.length > 0
        ? downReturns.reduce((sum, r) => sum + Math.pow(r - RISK_FREE_DAILY, 2), 0) / returns.length
        : variance;
      const downside_deviation_daily = Math.sqrt(downsideVariance);
      const downside_deviation_pct   = downside_deviation_daily * Math.sqrt(252) * 100;

      let sortino_ratio: number | null = null;
      if (downside_deviation_daily > 0) {
        const excess_return_daily = mean - RISK_FREE_DAILY;
        sortino_ratio = Math.round(((excess_return_daily * Math.sqrt(252)) / downside_deviation_daily) * 100) / 100;
      }

      // ── 1-day 95% VaR (Historical Simulation) ─────────────────────────────
      let var_95_pct: number | null = null;
      if (returns.length >= 20) {
        const sorted     = [...returns].sort((a, b) => a - b);
        const varIndex   = Math.floor(sorted.length * 0.05);
        var_95_pct       = Math.round(sorted[varIndex] * 100 * 100) / 100; // as %
      }

      // ── Beta vs IHSG ──────────────────────────────────────────────────────
      let beta: number | null = null;
      if (ihsgPrices && ihsgPrices.length >= prices.length) {
        // Align IHSG returns to same length as stock returns
        const offset = ihsgPrices.length - prices.length;
        const ihsgReturns: number[] = [];
        for (let i = 1 + offset; i < ihsgPrices.length; i++) {
          ihsgReturns.push((ihsgPrices[i] - ihsgPrices[i - 1]) / ihsgPrices[i - 1]);
        }
        const n = Math.min(returns.length, ihsgReturns.length);
        if (n >= 10) {
          const mStock = returns.slice(-n).reduce((a, b) => a + b, 0) / n;
          const mIhsg  = ihsgReturns.slice(-n).reduce((a, b) => a + b, 0) / n;
          let cov = 0, varIhsg = 0;
          for (let i = 0; i < n; i++) {
            cov     += (returns[returns.length - n + i] - mStock) * (ihsgReturns[ihsgReturns.length - n + i] - mIhsg);
            varIhsg += Math.pow(ihsgReturns[ihsgReturns.length - n + i] - mIhsg, 2);
          }
          beta = varIhsg > 0 ? Math.round((cov / varIhsg) * 100) / 100 : null;
        }
      }

      // ── Calmar Ratio ──────────────────────────────────────────────────────
      let calmar_ratio: number | null = null;
      const ann_return = calcAnnualisedReturn(prices);
      if (maxDrawdown < 0) {
        calmar_ratio = Math.round((ann_return / Math.abs(max_drawdown_pct)) * 100) / 100;
      }

      // ── Risk Score (higher = riskier) ─────────────────────────────────────
      let score = 30.0;

      // Volatility
      if (ann_vol > 50) score += 25;
      else if (ann_vol > 35) score += 18;
      else if (ann_vol > 20) score += 10;
      else if (ann_vol > 10) score += 3;

      // Drawdown
      if (max_drawdown_pct < -35) score += 25;
      else if (max_drawdown_pct < -20) score += 15;
      else if (max_drawdown_pct < -10) score += 8;
      else if (max_drawdown_pct < -5)  score += 3;

      // Spread
      if (avg_spread > 5.0) score += 20;
      else if (avg_spread > 2.0) score += 10;
      else if (avg_spread > 1.0) score += 5;

      // Liquidity volume
      if (avg_volume < 100_000)       score += 25;
      else if (avg_volume < 1_000_000) score += 10;
      else if (avg_volume > 20_000_000) score -= 10;

      // Beta modifier (high beta = higher risk)
      if (beta !== null) {
        if (beta > 1.5) score += 10;
        else if (beta > 1.2) score += 5;
        else if (beta < 0.5) score -= 5; // defensive stock = lower risk
      }

      // Sharpe modifier (good Sharpe = lower risk-adjusted risk)
      if (sharpe_ratio !== null) {
        if (sharpe_ratio > 1.5) score -= 8;
        else if (sharpe_ratio > 0.5) score -= 3;
        else if (sharpe_ratio < -0.5) score += 8;
      }

      score = Math.max(0, Math.min(100, score));

      // ── Summary ───────────────────────────────────────────────────────────
      let summary = "Risiko moderat.";
      const betaStr   = beta !== null ? ` Beta: ${beta.toFixed(2)}.` : "";
      const sharpeStr = sharpe_ratio !== null ? ` Sharpe: ${sharpe_ratio.toFixed(2)}.` : "";
      if (score >= 70) {
        summary = `High Risk. Volatilitas ${ann_vol.toFixed(1)}% p.a., Max Drawdown ${max_drawdown_pct.toFixed(1)}%.${betaStr}${sharpeStr}`;
      } else if (score >= 40) {
        summary = `Moderate Risk. Volatilitas ${ann_vol.toFixed(1)}% p.a.${betaStr}${sharpeStr}`;
      } else {
        summary = `Low Risk. Stabil, likuid, Max Drawdown terbatas.${betaStr}${sharpeStr}`;
      }

      return {
        score: Math.round(score * 100) / 100,
        summary,
        metrics: {
          volatility_annualized_pct: Math.round(ann_vol * 100) / 100,
          max_drawdown_pct:          Math.round(max_drawdown_pct * 100) / 100,
          average_spread_pct:        Math.round(avg_spread * 100) / 100,
          average_volume:            Math.round(avg_volume),
          beta,
          sharpe_ratio,
          sortino_ratio,
          var_95_pct,
          downside_deviation_pct:    Math.round(downside_deviation_pct * 100) / 100,
          calmar_ratio,
        },
      };
    } catch (e) {
      console.error(`Error in risk analysis: ${e}`);
      return this._defaultResult();
    }
  }

  private _defaultResult(): RiskResult {
    return {
      score: 50.0,
      summary: "Insufficient data for risk analysis.",
      metrics: {
        volatility_annualized_pct: 20,
        max_drawdown_pct: 0,
        average_spread_pct: 0.5,
        average_volume: 0,
        beta: null,
        sharpe_ratio: null,
        sortino_ratio: null,
        var_95_pct: null,
        downside_deviation_pct: 15,
        calmar_ratio: null,
      },
    };
  }
}
