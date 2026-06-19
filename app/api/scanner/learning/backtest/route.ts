import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

function getTradeReturn(row: any): number {
  const entry = Number(row.close_price);
  if (entry <= 0) return 0;
  if (row.tp_reached && row.tp) return (Number(row.tp) - entry) / entry;
  if (row.sl_reached && row.sl) return (Number(row.sl) - entry) / entry;
  return Number(row.return_20d ?? row.return_10d ?? row.return_5d ?? 0);
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const startDate = body.startDate || "2026-01-01";
    const endDate = body.endDate || new Date().toISOString().split("T")[0];
    const strategy = body.strategy || "ALL";
    const initialCapital = Number(body.initialCapital || 100000000);
    const riskPerTrade = Number(body.riskPerTrade || 1); // 1% of capital risked based on SL

    // Fetch recommendations in date range
    let query = supabase
      .from("recommendation_history")
      .select("*")
      .gte("scan_date", startDate)
      .lte("scan_date", endDate)
      .order("scan_date", { ascending: true });

    if (strategy !== "ALL") {
      query = query.eq("recommendation", strategy);
    }

    const { data: recommendations, error } = await query;
    if (error) throw error;

    const rows = recommendations || [];
    let capital = initialCapital;
    const trades: any[] = [];
    const equityCurve: any[] = [];

    // Group trades by date to update equity curve day-by-day
    const dailyReturnsMap: Record<string, number> = {};

    rows.forEach((rec: any) => {
      const entryPrice = Number(rec.close_price);
      if (entryPrice <= 0) return;

      const tradeReturn = getTradeReturn(rec);
      const slPrice = rec.sl ? Number(rec.sl) : null;
      const tpPrice = rec.tp ? Number(rec.tp) : null;

      // Position sizing: risk amount is X% of current capital
      const riskAmount = capital * (riskPerTrade / 100);
      let allocatedCapital = capital * 0.10; // Default size: 10% of portfolio

      if (slPrice && slPrice < entryPrice) {
        const riskPerShare = entryPrice - slPrice;
        const shares = riskAmount / riskPerShare;
        const totalCost = shares * entryPrice;
        allocatedCapital = Math.min(totalCost, capital * 0.20); // Limit allocation to 20% of capital
      }

      const pnl = allocatedCapital * tradeReturn;
      capital += pnl;

      trades.push({
        date: rec.scan_date,
        ticker: rec.ticker,
        company_name: rec.company_name,
        recommendation: rec.recommendation,
        entry_price: entryPrice,
        tp: tpPrice,
        sl: slPrice,
        trade_return: Math.round(tradeReturn * 10000) / 100, // percentage
        pnl: Math.round(pnl),
        holding_days: rec.holding_days ?? 20,
        result: rec.prediction_result || "NEUTRAL"
      });

      // Record daily equity points
      dailyReturnsMap[rec.scan_date] = capital;
    });

    // Populate equity curve sorted chronologically
    Object.keys(dailyReturnsMap)
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
      .forEach((date) => {
        equityCurve.push({
          date,
          capital: Math.round(dailyReturnsMap[date])
        });
      });

    // If no trades took place, mock baseline
    if (equityCurve.length === 0) {
      equityCurve.push({ date: startDate, capital: initialCapital });
      equityCurve.push({ date: endDate, capital: initialCapital });
    }

    // Monthly breakdown
    const monthlyMap: Record<string, number> = {};
    trades.forEach((t) => {
      const month = t.date.substring(0, 7); // YYYY-MM
      monthlyMap[month] = (monthlyMap[month] || 0) + t.pnl;
    });
    const monthlyPerformance = Object.entries(monthlyMap).map(([month, pnl]) => ({
      month,
      pnl: Math.round(pnl),
      return_pct: Math.round((pnl / initialCapital) * 10000) / 100
    })).sort((a, b) => a.month.localeCompare(b.month));

    const totalReturn = capital - initialCapital;
    const totalReturnPct = (totalReturn / initialCapital) * 100;

    const evaluated = trades.filter((t) => t.result !== "NEUTRAL");
    const wins = evaluated.filter((t) => t.result === "SUCCESS").length;
    const winRate = evaluated.length > 0 ? (wins / evaluated.length) * 100 : 0;

    let grossProfit = 0;
    let grossLoss = 0;
    trades.forEach((t) => {
      if (t.pnl > 0) grossProfit += t.pnl;
      else grossLoss += Math.abs(t.pnl);
    });
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;

    // Maximum drawdown
    let peak = initialCapital;
    let maxDd = 0;
    equityCurve.forEach((pt) => {
      if (pt.capital > peak) peak = pt.capital;
      const dd = (pt.capital - peak) / peak;
      if (dd < maxDd) maxDd = dd;
    });

    const bestTrade = trades.length > 0 ? [...trades].sort((a, b) => b.pnl - a.pnl)[0] : null;
    const worstTrade = trades.length > 0 ? [...trades].sort((a, b) => a.pnl - b.pnl)[0] : null;

    return NextResponse.json({
      total_trades: trades.length,
      initial_capital: initialCapital,
      final_capital: Math.round(capital),
      total_return: Math.round(totalReturn),
      total_return_pct: Math.round(totalReturnPct * 100) / 100,
      win_rate: Math.round(winRate * 10) / 10,
      profit_factor: Math.round(profitFactor * 100) / 100,
      max_drawdown: Math.round(maxDd * 10000) / 100, // percentage
      trades,
      equityCurve,
      monthlyPerformance,
      bestTrade,
      worstTrade
    });
  } catch (err: any) {
    console.error("Backtest failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
