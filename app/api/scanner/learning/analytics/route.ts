import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

function getTradeReturn(row: any): number {
  const entry = Number(row.close_price);
  if (entry <= 0) return 0;
  if (row.tp_reached && row.tp) return (Number(row.tp) - entry) / entry;
  if (row.sl_reached && row.sl) return (Number(row.sl) - entry) / entry;
  return Number(row.return_20d ?? row.return_10d ?? row.return_5d ?? 0);
}

function calculateSharpe(returns: number[]): number {
  if (returns.length === 0) return 0;
  const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + Math.pow(b - avg, 2), 0) / returns.length;
  const stdDev = Math.sqrt(variance);
  return stdDev > 0 ? avg / stdDev : 0;
}

function calculateSortino(returns: number[]): number {
  if (returns.length === 0) return 0;
  const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
  const negativeReturns = returns.filter((r) => r < 0);
  if (negativeReturns.length === 0) return avg > 0 ? 10 : 0; // high default if no downside
  const downsideVariance = negativeReturns.reduce((a, b) => a + Math.pow(b, 2), 0) / returns.length;
  const downsideDeviation = Math.sqrt(downsideVariance);
  return downsideDeviation > 0 ? avg / downsideDeviation : 0;
}

export async function GET() {
  try {
    // 1. Fetch completed or resolved recommendations
    const { data: rows, error } = await supabase
      .from("recommendation_history")
      .select("*")
      .order("scan_date", { ascending: false });

    if (error) throw error;
    const history = rows || [];

    const strategyGroups: Record<string, any[]> = {
      INTRADAY: [],
      SWING: [],
      LONGTERM: [],
      NEUTRAL: [],
    };

    history.forEach((row) => {
      const rec = row.recommendation?.toUpperCase();
      if (strategyGroups[rec] !== undefined) {
        strategyGroups[rec].push(row);
      } else {
        strategyGroups["NEUTRAL"].push(row);
      }
    });

    // 2. Compute performance metrics per strategy
    const strategyStats = Object.keys(strategyGroups).map((strat) => {
      const groupRows = strategyGroups[strat];
      const total = groupRows.length;
      const evaluated = groupRows.filter((r) => r.prediction_result !== "NEUTRAL" && r.prediction_result !== null);
      
      const wins = evaluated.filter((r) => r.prediction_result === "SUCCESS").length;
      const winRate = evaluated.length > 0 ? (wins / evaluated.length) * 100 : 0;

      const tradeReturns = groupRows.map((r) => getTradeReturn(r));
      const avgReturn = tradeReturns.length > 0 ? (tradeReturns.reduce((a, b) => a + b, 0) / tradeReturns.length) * 100 : 0;

      const holdingPeriods = groupRows.map((r) => r.holding_days).filter((h) => h !== null && h !== undefined);
      const avgHolding = holdingPeriods.length > 0 ? holdingPeriods.reduce((a, b) => a + b, 0) / holdingPeriods.length : 0;

      const drawdowns = groupRows.map((r) => Number(r.max_drawdown || 0));
      const maxDrawdown = drawdowns.length > 0 ? Math.min(...drawdowns) * 100 : 0;

      // Profit Factor
      let grossProfit = 0;
      let grossLoss = 0;
      tradeReturns.forEach((ret) => {
        if (ret > 0) grossProfit += ret;
        else grossLoss += Math.abs(ret);
      });
      const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;

      // Sharpe & Sortino
      const sharpe = calculateSharpe(tradeReturns);
      const sortino = calculateSortino(tradeReturns);

      // Risk Reward Average
      const rrRatios = groupRows
        .filter((r) => r.tp && r.sl && r.close_price)
        .map((r) => {
          const entry = Number(r.close_price);
          const tp = Number(r.tp);
          const sl = Number(r.sl);
          const risk = entry - sl;
          return risk > 0 ? (tp - entry) / risk : 0;
        })
        .filter((rr) => rr > 0);
      const avgRR = rrRatios.length > 0 ? rrRatios.reduce((a, b) => a + b, 0) / rrRatios.length : 0;

      return {
        strategy: strat,
        total_signals: total,
        evaluated_signals: evaluated.length,
        win_rate: Math.round(winRate * 10) / 10,
        avg_return: Math.round(avgReturn * 100) / 100,
        avg_holding_days: Math.round(avgHolding * 10) / 10,
        max_drawdown: Math.round(maxDrawdown * 100) / 100,
        profit_factor: Math.round(profitFactor * 100) / 100,
        sharpe_ratio: Math.round(sharpe * 100) / 100,
        sortino_ratio: Math.round(sortino * 100) / 100,
        avg_risk_reward: Math.round(avgRR * 100) / 100,
      };
    });

    // 3. Indicator Feature Performance Analytics
    const indicators = [
      {
        name: "Technical Score > 80",
        filter: (r: any) => Number(r.technical_score) > 80,
      },
      {
        name: "Flow Score > 70",
        filter: (r: any) => Number(r.flow_score) > 70,
      },
      {
        name: "Relative Strength > 10%",
        filter: (r: any) => Number(r.relative_strength_score) > 10,
      },
      {
        name: "Market Bull Regime",
        filter: (r: any) => Number(r.market_score) > 70,
      },
      {
        name: "Market Bear Regime",
        filter: (r: any) => Number(r.market_score) < 40,
      },
    ];

    const indicatorStats = indicators.map((ind) => {
      const filtered = history.filter(ind.filter);
      const total = filtered.length;
      const evaluated = filtered.filter((r) => r.prediction_result !== "NEUTRAL" && r.prediction_result !== null);
      const wins = evaluated.filter((r) => r.prediction_result === "SUCCESS").length;
      const winRate = evaluated.length > 0 ? (wins / evaluated.length) * 100 : 0;
      const returns = filtered.map((r) => getTradeReturn(r));
      const avgReturn = returns.length > 0 ? (returns.reduce((a, b) => a + b, 0) / returns.length) * 100 : 0;

      return {
        feature: ind.name,
        count: total,
        win_rate: Math.round(winRate * 10) / 10,
        avg_return: Math.round(avgReturn * 100) / 100,
      };
    });

    // Sort features to identify most and least predictive features
    const sortedFeatures = [...indicatorStats].sort((a, b) => b.win_rate - a.win_rate);
    const mostPredictive = sortedFeatures.slice(0, 3);
    const leastPredictive = [...sortedFeatures].reverse().slice(0, 2);

    // 4. Opportunity Score Analytics
    const brackets = [
      { label: "Score 90–100", min: 90, max: 100 },
      { label: "Score 80–89", min: 80, max: 89 },
      { label: "Score 70–79", min: 70, max: 79 },
      { label: "Score 60–69", min: 60, max: 69 },
    ];

    const scoreStats = brackets.map((b) => {
      const filtered = history.filter(
        (r) => Number(r.opportunity_score) >= b.min && Number(r.opportunity_score) <= b.max
      );
      const total = filtered.length;
      const evaluated = filtered.filter((r) => r.prediction_result !== "NEUTRAL" && r.prediction_result !== null);
      const wins = evaluated.filter((r) => r.prediction_result === "SUCCESS").length;
      const winRate = evaluated.length > 0 ? (wins / evaluated.length) * 100 : 0;
      const returns = filtered.map((r) => getTradeReturn(r));
      const avgReturn = returns.length > 0 ? (returns.reduce((a, b) => a + b, 0) / returns.length) * 100 : 0;

      return {
        bracket: b.label,
        count: total,
        win_rate: Math.round(winRate * 10) / 10,
        avg_return: Math.round(avgReturn * 100) / 100,
      };
    });

    // 5. Performance by Sector & Regime
    const sectorsMap: Record<string, { total: number; wins: number }> = {};
    const regimesMap: Record<string, { total: number; wins: number }> = {};

    history.forEach((row) => {
      const sec = row.sector || "Unknown";
      if (!sectorsMap[sec]) sectorsMap[sec] = { total: 0, wins: 0 };
      
      const mScore = Number(row.market_score || 50);
      const regime = mScore >= 70 ? "BULL" : mScore < 40 ? "BEAR" : "SIDEWAYS";
      if (!regimesMap[regime]) regimesMap[regime] = { total: 0, wins: 0 };

      if (row.prediction_result !== "NEUTRAL" && row.prediction_result !== null) {
        sectorsMap[sec].total++;
        regimesMap[regime].total++;
        if (row.prediction_result === "SUCCESS") {
          sectorsMap[sec].wins++;
          regimesMap[regime].wins++;
        }
      }
    });

    const sectorStats = Object.entries(sectorsMap).map(([sector, data]) => ({
      sector,
      count: data.total,
      win_rate: data.total > 0 ? Math.round((data.wins / data.total) * 1000) / 10 : 0,
    })).sort((a, b) => b.win_rate - a.win_rate);

    const regimeStats = Object.entries(regimesMap).map(([regime, data]) => ({
      regime,
      count: data.total,
      win_rate: data.total > 0 ? Math.round((data.wins / data.total) * 1000) / 10 : 0,
    }));

    return NextResponse.json({
      strategyStats,
      indicatorStats,
      mostPredictive,
      leastPredictive,
      scoreStats,
      sectorStats,
      regimeStats,
      total_records: history.length,
    });
  } catch (err: any) {
    console.error("Failed to generate analytics:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
