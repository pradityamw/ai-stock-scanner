export interface RiskResult {
  score: number;
  summary: string;
  metrics: {
    volatility_annualized_pct: number;
    max_drawdown_pct: number;
    average_spread_pct: number;
    average_volume: number;
  };
}

export class RiskAnalystAgent {
  analyze(ticker: string, prices: number[], highs: number[], lows: number[], volumes: number[]): RiskResult {
    try {
      if (!prices || prices.length < 10) {
        return {
          score: 50.0,
          summary: "Insufficient data for risk analysis.",
          metrics: { volatility_annualized_pct: 20, max_drawdown_pct: 0, average_spread_pct: 0.5, average_volume: 0 }
        };
      }

      // Calculate Volatility (standard deviation of daily returns)
      const returns: number[] = [];
      for (let i = 1; i < prices.length; i++) {
        const ret = (prices[i] - prices[i - 1]) / prices[i - 1];
        returns.push(ret);
      }
      
      const mean = returns.reduce((a: number, b: number) => a + b, 0) / returns.length;
      const variance = returns.reduce((a: number, b: number) => a + Math.pow(b - mean, 2), 0) / returns.length;
      const daily_vol = Math.sqrt(variance);
      const ann_vol = daily_vol * Math.sqrt(252) * 100; // annualized percentage

      // Calculate Max Drawdown (90 days)
      let peak = prices[0];
      let maxDrawdown = 0;
      for (const p of prices) {
        if (p > peak) peak = p;
        const dd = (p - peak) / peak;
        if (dd < maxDrawdown) maxDrawdown = dd;
      }
      const max_drawdown_pct = maxDrawdown * 100;

      // Average daily spread (High-Low / Close)
      let spreadSum = 0;
      for (let i = 0; i < prices.length; i++) {
        spreadSum += (highs[i] - lows[i]) / prices[i];
      }
      const avg_spread = (spreadSum / prices.length) * 100;

      // Avg Volume
      const avg_volume = volumes.reduce((a: number, b: number) => a + b, 0) / volumes.length;

      // Risk score calculation (higher is riskier)
      let score = 30.0;

      // Volatility
      if (ann_vol > 50) score += 25;
      else if (ann_vol > 30) score += 15;
      else if (ann_vol > 15) score += 5;

      // Drawdown
      if (max_drawdown_pct < -30) score += 25;
      else if (max_drawdown_pct < -15) score += 15;
      else if (max_drawdown_pct < -5) score += 5;

      // Spread
      if (avg_spread > 5.0) score += 20;
      else if (avg_spread > 2.0) score += 10;

      // Liquidity volume
      if (avg_volume < 100_000) score += 25;
      else if (avg_volume < 1_000_000) score += 10;
      else if (avg_volume > 20_000_000) score -= 10;

      score = Math.max(0, Math.min(100, score));

      let summary = "Moderate Risk. Balanced volatility and average liquidity.";
      if (score >= 70) {
        summary = "High Risk. High volatility, high spread, and significant potential drawdown. Suitable only for experienced traders with tight stop losses.";
      } else if (score >= 40) {
        summary = "Moderate Risk. Balanced volatility and average liquidity. Typical risk profiles for swing trading.";
      } else {
        summary = "Low Risk. Highly liquid with stable price movements and low historical drawdown. Ideal for long-term holds.";
      }

      return {
        score: Math.round(score * 100) / 100,
        summary,
        metrics: {
          volatility_annualized_pct: Math.round(ann_vol * 100) / 100,
          max_drawdown_pct: Math.round(max_drawdown_pct * 100) / 100,
          average_spread_pct: Math.round(avg_spread * 100) / 100,
          average_volume: Math.round(avg_volume)
        }
      };

    } catch (e) {
      console.error(`Error in risk analysis: ${e}`);
      return {
        score: 50.0,
        summary: "Risk analysis failed.",
        metrics: { volatility_annualized_pct: 20, max_drawdown_pct: 0, average_spread_pct: 0.5, average_volume: 0 }
      };
    }
  }
}
