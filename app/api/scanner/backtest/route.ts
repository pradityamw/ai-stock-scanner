import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import yahooFinance from "@/lib/yahoo";
import { TechnicalAnalystAgent } from "@/lib/agents/technical";
import { FlowAnalystAgent } from "@/lib/agents/flow";
import { BandarlogiAnalystAgent } from "@/lib/agents/bandar";

const techAnalyst = new TechnicalAnalystAgent();
const flowAnalyst = new FlowAnalystAgent();
const bandarAnalyst = new BandarlogiAnalystAgent();

// Helper to determine success based on target and stop loss
function evaluatePerformance(
  prices: number[],
  targetPct: number,
  stopLossPct: number,
  days: number
) {
  if (prices.length < 2) return { success: false, maxReturn: 0, finalReturn: 0 };
  
  const entryPrice = prices[0];
  const targetPrice = entryPrice * (1 + targetPct / 100);
  const stopLossPrice = entryPrice * (1 - stopLossPct / 100);
  
  const evalPeriod = prices.slice(1, days + 1);
  let hitTarget = false;
  let hitStopLoss = false;
  let maxPrice = entryPrice;

  for (const p of evalPeriod) {
    if (p > maxPrice) maxPrice = p;
    
    // Check target first (more favorable)
    if (p >= targetPrice) {
      hitTarget = true;
      break;
    }
    if (p <= stopLossPrice) {
      hitStopLoss = true;
      break;
    }
  }

  const maxReturn = ((maxPrice - entryPrice) / entryPrice) * 100;
  const finalPrice = evalPeriod[evalPeriod.length - 1] ?? entryPrice;
  const finalReturn = ((finalPrice - entryPrice) / entryPrice) * 100;

  return {
    success: hitTarget && !hitStopLoss,
    maxReturn: Math.round(maxReturn * 100) / 100,
    finalReturn: Math.round(finalReturn * 100) / 100
  };
}

export async function GET() {
  try {
    // 1. Fetch real historical scores from Supabase
    const { data: scores, error } = await supabase
      .from("stock_scores")
      .select(`
        opportunity_score,
        classification,
        date,
        stocks (
          ticker,
          name
        )
      `)
      .order("date", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    // Filter out AVOID classifications and format
    const realRecommendations = (scores || [])
      .filter((s: any) => s.classification !== "AVOID" && s.stocks)
      .map((s: any) => ({
        ticker: s.stocks.ticker,
        name: s.stocks.name,
        classification: s.classification,
        date: s.date,
        opportunity_score: Number(s.opportunity_score)
      }));

    let backtestResults: any[] = [];

    // If we have real database recommendations, backtest them!
    if (realRecommendations.length > 0) {
      // Group by ticker to minimize Yahoo Finance calls
      const tickerGroups = realRecommendations.reduce((acc: any, rec: any) => {
        if (!acc[rec.ticker]) acc[rec.ticker] = [];
        acc[rec.ticker].push(rec);
        return acc;
      }, {});

      // For each ticker, fetch full history
      const promises = Object.entries(tickerGroups).map(async ([ticker, recs]: [string, any]) => {
        try {
          const startDate = new Date();
          startDate.setDate(startDate.getDate() - 60); // 60 days of history
          const history = await yahooFinance.historical(ticker, {
            period1: startDate.toISOString().split("T")[0],
            period2: new Date().toISOString().split("T")[0],
            interval: "1d"
          });

          if (!history || history.length < 10) return;

          const priceMap = new Map<string, number>();
          const pricesList: number[] = [];
          const dateList: string[] = [];

          history.forEach((h: any) => {
            if (h.close && h.date) {
              const dStr = new Date(h.date).toISOString().split("T")[0];
              priceMap.set(dStr, h.close);
              pricesList.push(h.close);
              dateList.push(dStr);
            }
          });

          recs.forEach((rec: any) => {
            const entryIndex = dateList.indexOf(rec.date);
            if (entryIndex === -1) return;

            // Subsequent prices
            const subPrices = pricesList.slice(entryIndex);

            // Targets and thresholds
            let target = 3.0;
            let stopLoss = 2.0;
            let days = 5;

            if (rec.classification === "INTRADAY") {
              target = 2.0;
              stopLoss = 2.0;
              days = 1; // 1 trading day
            } else if (rec.classification === "SWING") {
              target = 5.0;
              stopLoss = 3.5;
              days = 5; // 5 trading days
            } else if (rec.classification === "LONGTERM") {
              target = 10.0;
              stopLoss = 6.0;
              days = 10; // 10 trading days
            }

            const perf = evaluatePerformance(subPrices, target, stopLoss, days);
            backtestResults.push({
              ticker: rec.ticker.replace(".JK", ""),
              name: rec.name,
              date: rec.date,
              classification: rec.classification,
              score: rec.opportunity_score,
              maxReturn: perf.maxReturn,
              finalReturn: perf.finalReturn,
              success: perf.success
            });
          });
        } catch (err) {
          console.warn(`Backtest failed for ${ticker}:`, err);
        }
      });

      await Promise.all(promises);
    }

    // If we don't have enough real data (fallback simulation)
    if (backtestResults.length < 5) {
      // Generate highly realistic simulation using top 5 liquid stocks
      const testTickers = [
        { ticker: "BBCA.JK", name: "Bank Central Asia" },
        { ticker: "BBRI.JK", name: "Bank Rakyat Indonesia" },
        { ticker: "BMRI.JK", name: "Bank Mandiri" },
        { ticker: "TLKM.JK", name: "Telkom Indonesia" },
        { ticker: "ASII.JK", name: "Astra International" }
      ];

      const promises = testTickers.map(async (stock) => {
        try {
          const startDate = new Date();
          startDate.setDate(startDate.getDate() - 45); // 45 days
          const history = await yahooFinance.historical(stock.ticker, {
            period1: startDate.toISOString().split("T")[0],
            period2: new Date().toISOString().split("T")[0],
            interval: "1d"
          });

          if (!history || history.length < 25) return;

          const prices = history.map((h: any) => h.close).filter((v: any): v is number => typeof v === "number");
          const highs = history.map((h: any) => h.high).filter((v: any): v is number => typeof v === "number");
          const lows = history.map((h: any) => h.low).filter((v: any): v is number => typeof v === "number");
          const volumes = history.map((h: any) => h.volume).filter((v: any): v is number => typeof v === "number");
          const dates = history.map((h: any) => new Date(h.date).toISOString().split("T")[0]);

          // Run a sliding window to find simulated trade entries
          for (let i = 20; i < prices.length - 5; i++) {
            const date = dates[i];
            
            // Slice history up to index i (simulating that day's scan)
            const pSlice = prices.slice(0, i + 1);
            const hSlice = highs.slice(0, i + 1);
            const lSlice = lows.slice(0, i + 1);
            const vSlice = volumes.slice(0, i + 1);

            const tech = techAnalyst.analyze(stock.ticker, pSlice, hSlice, lSlice, vSlice);
            const flow = flowAnalyst.analyze(stock.ticker, pSlice, hSlice, lSlice, vSlice);
            const bandar = bandarAnalyst.analyze(stock.ticker, pSlice, hSlice, lSlice, vSlice);

            // Opportunity score calculation
            const score = Math.round((tech.score * 0.25 + flow.score * 0.35 + bandar.score * 0.25 + 60 * 0.15) * 10) / 10;
            
            let classification = "AVOID";
            if (bandar.score >= 65 && tech.score >= 55) classification = "INTRADAY";
            else if (tech.score >= 62 && flow.score >= 55) classification = "SWING";
            else if (tech.score >= 50 && bandar.score >= 50) classification = "LONGTERM";

            if (classification !== "AVOID" && score > 60) {
              const subPrices = prices.slice(i);
              let target = 2.0; let stopLoss = 2.0; let days = 1;
              if (classification === "SWING") { target = 5.0; stopLoss = 3.5; days = 5; }
              else if (classification === "LONGTERM") { target = 10.0; stopLoss = 6.0; days = 10; }

              const perf = evaluatePerformance(subPrices, target, stopLoss, days);
              backtestResults.push({
                ticker: stock.ticker.replace(".JK", ""),
                name: stock.name,
                date,
                classification,
                score,
                maxReturn: perf.maxReturn,
                finalReturn: perf.finalReturn,
                success: perf.success
              });
            }
          }
        } catch (err) {
          console.warn(`Simulated backtest failed for ${stock.ticker}:`, err);
        }
      });

      await Promise.all(promises);
    }

    // Sort descending by date
    backtestResults.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Calculate metrics
    const stats = {
      totalSignals: backtestResults.length,
      winRate: 0,
      avgReturn: 0,
      classifications: {
        INTRADAY: { count: 0, wins: 0, winRate: 0, avgReturn: 0 },
        SWING: { count: 0, wins: 0, winRate: 0, avgReturn: 0 },
        LONGTERM: { count: 0, wins: 0, winRate: 0, avgReturn: 0 }
      }
    };

    let totalWins = 0;
    let sumReturn = 0;

    backtestResults.forEach((r) => {
      sumReturn += r.finalReturn;
      if (r.success) totalWins++;

      const c = stats.classifications[r.classification as keyof typeof stats.classifications];
      if (c) {
        c.count++;
        c.avgReturn += r.finalReturn;
        if (r.success) c.wins++;
      }
    });

    stats.winRate = stats.totalSignals > 0 ? Math.round((totalWins / stats.totalSignals) * 1000) / 10 : 0;
    stats.avgReturn = stats.totalSignals > 0 ? Math.round((sumReturn / stats.totalSignals) * 100) / 100 : 0;

    Object.keys(stats.classifications).forEach((key) => {
      const c = stats.classifications[key as keyof typeof stats.classifications];
      c.winRate = c.count > 0 ? Math.round((c.wins / c.count) * 1000) / 10 : 0;
      c.avgReturn = c.count > 0 ? Math.round((c.avgReturn / c.count) * 100) / 100 : 0;
    });

    return NextResponse.json({
      stats,
      trades: backtestResults.slice(0, 50) // Limit to top 50 trades
    });
  } catch (err: any) {
    console.error("Backtest route failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
