import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import yahooFinance from "@/lib/yahoo";

/**
 * GET /api/cron/update-outcomes
 * Updates historical recommendations with real outcomes (1d-20d returns, TP/SL hits, max drawdown, prediction status).
 * Can be run via CRON job or manually.
 */
export async function GET(request: Request) {
  try {
    // 1. Fetch unresolved recommendations from the last 40 days
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 40);
    const cutoffStr = cutoff.toISOString().split("T")[0];

    const { data: pending, error: dbErr } = await supabase
      .from("recommendation_history")
      .select("*")
      .gt("scan_date", cutoffStr)
      .or("prediction_result.eq.NEUTRAL,prediction_result.is.null");

    if (dbErr) throw dbErr;
    if (!pending || pending.length === 0) {
      return NextResponse.json({ message: "No pending recommendations to update." });
    }

    console.log(`[Outcome Tracker] Found ${pending.length} pending recommendations to evaluate.`);
    let updatedCount = 0;

    // 2. Loop through recommendations and fetch actual prices
    for (const rec of pending) {
      try {
        const entryDate = new Date(rec.scan_date);
        const endDate = new Date(entryDate);
        endDate.setDate(endDate.getDate() + 35); // 35 calendar days (~25 trading days)

        const hist = await yahooFinance.historical(rec.ticker, {
          period1: entryDate.toISOString().split("T")[0],
          period2: endDate.toISOString().split("T")[0],
          interval: "1d",
        }).catch(() => null);

        if (!hist || hist.length === 0) continue;

        // Sort ascending by date
        const sortedBars = hist
          .filter((h: any) => h.close !== undefined)
          .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

        if (sortedBars.length < 2) continue;

        const entryPrice = Number(rec.close_price);
        const tpPrice = rec.tp ? Number(rec.tp) : null;
        const slPrice = rec.sl ? Number(rec.sl) : null;

        // Returns at day 1, 3, 5, 10, 20
        const ret1d = sortedBars[1] ? (sortedBars[1].close - entryPrice) / entryPrice : null;
        const ret3d = sortedBars[3] ? (sortedBars[3].close - entryPrice) / entryPrice : null;
        const ret5d = sortedBars[5] ? (sortedBars[5].close - entryPrice) / entryPrice : null;
        const ret10d = sortedBars[10] ? (sortedBars[10].close - entryPrice) / entryPrice : null;
        const ret20d = sortedBars[20] ? (sortedBars[20].close - entryPrice) / entryPrice : null;

        // Track TP/SL hits
        let tpReached = false;
        let slReached = false;
        let holdingDays = 0;
        let maxHigh = entryPrice;
        let minLow = entryPrice;

        const evaluationLimit = Math.min(20, sortedBars.length - 1);
        for (let t = 1; t <= evaluationLimit; t++) {
          const bar = sortedBars[t];
          const high = bar.high ?? bar.close;
          const low = bar.low ?? bar.close;

          if (high > maxHigh) maxHigh = high;
          if (low < minLow) minLow = low;

          holdingDays = t;

          // Check SL first for conservatism
          if (slPrice && low <= slPrice) {
            slReached = true;
            break;
          }
          if (tpPrice && high >= tpPrice) {
            tpReached = true;
            break;
          }
        }

        const maxGain = (maxHigh - entryPrice) / entryPrice;
        const maxDrawdown = (minLow - entryPrice) / entryPrice;

        // Determine prediction status
        let predictionResult = "NEUTRAL";
        if (tpReached) {
          predictionResult = "SUCCESS";
        } else if (slReached) {
          predictionResult = "FAILED";
        } else if (evaluationLimit >= 10) {
          // If held 10+ days without hitting TP/SL
          const latestReturn = (sortedBars[evaluationLimit].close - entryPrice) / entryPrice;
          if (latestReturn >= 0.05) {
            predictionResult = "SUCCESS";
          } else if (latestReturn <= -0.05) {
            predictionResult = "FAILED";
          } else if (evaluationLimit === 20) {
            predictionResult = latestReturn >= 0 ? "SUCCESS" : "FAILED";
          }
        }

        // Calculate success probability based on historical stats (or default)
        const successProbability = predictionResult === "SUCCESS" ? 100 : predictionResult === "FAILED" ? 0 : 50;

        // Update record
        const { error: updateErr } = await supabase
          .from("recommendation_history")
          .update({
            return_1d: ret1d !== null ? Math.round(ret1d * 10000) / 10000 : null,
            return_3d: ret3d !== null ? Math.round(ret3d * 10000) / 10000 : null,
            return_5d: ret5d !== null ? Math.round(ret5d * 10000) / 10000 : null,
            return_10d: ret10d !== null ? Math.round(ret10d * 10000) / 10000 : null,
            return_20d: ret20d !== null ? Math.round(ret20d * 10000) / 10000 : null,
            max_gain: Math.round(maxGain * 10000) / 10000,
            max_drawdown: Math.round(maxDrawdown * 10000) / 10000,
            tp_reached: tpReached,
            sl_reached: slReached,
            holding_days: holdingDays,
            prediction_result: predictionResult,
            success_probability: successProbability
          })
          .eq("id", rec.id);

        if (!updateErr) updatedCount++;
      } catch (err: any) {
        console.warn(`[Outcome Tracker] Failed to update ${rec.ticker}:`, err.message || err);
      }
    }

    return NextResponse.json({
      message: `Completed outcome tracking loop. Updated ${updatedCount} recommendations.`
    });
  } catch (err: any) {
    console.error("Outcome tracking failed:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}

export const dynamic = "force-dynamic";
