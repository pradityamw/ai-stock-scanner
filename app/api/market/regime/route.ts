import { NextResponse } from "next/server";
import yahooFinance from "@/lib/yahoo";
import { EMA } from "technicalindicators";

export async function GET() {
  try {
    const today = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 100); // 100 days ago is plenty for EMA50

    // Fetch IHSG (^JKSE) historical data
    const history = await yahooFinance.historical("^JKSE", {
      period1: startDate.toISOString().split("T")[0],
      period2: today.toISOString().split("T")[0],
      interval: "1d"
    });

    if (!history || history.length < 50) {
      // Return fallback regime if data unavailable
      return NextResponse.json({
        status: "BULLISH",
        value: 7200,
        change: 0.25,
        ema20: 7150,
        ema50: 7100,
        confidence: 60.0,
        message: "IHSG data unavailable, falling back to neutral-bullish."
      });
    }

    const prices = history
      .map((h: any) => h.close)
      .filter((v: any): v is number => typeof v === "number");

    const latestPrice = prices[prices.length - 1];
    const prevPrice = prices[prices.length - 2];
    const dailyChange = ((latestPrice - prevPrice) / prevPrice) * 100;

    // Calculate EMAs
    const ema20Arr = EMA.calculate({ values: prices, period: 20 });
    const ema50Arr = EMA.calculate({ values: prices, period: 50 });

    const ema20 = ema20Arr[ema20Arr.length - 1] ?? latestPrice;
    const ema50 = ema50Arr[ema50Arr.length - 1] ?? latestPrice;

    let status = "SIDEWAYS";
    let message = "IHSG berkonsolidasi di dekat level moving average.";
    let confidence = 50.0;

    if (latestPrice > ema20 && ema20 > ema50) {
      status = "BULLISH";
      message = "IHSG mempertahankan tren naik di atas EMA 20 dan EMA 50.";
      confidence = 80.0;
    } else if (latestPrice < ema20 && ema20 < ema50) {
      status = "BEARISH";
      message = "IHSG berada dalam tren turun di bawah EMA 20 dan EMA 50.";
      confidence = 80.0;
    } else {
      // Sideways state transitions
      if (latestPrice > ema20) {
        message = "IHSG mencoba breakout ke atas EMA 20.";
        confidence = 55.0;
      } else {
        message = "IHSG mengalami tekanan jual jangka pendek di bawah EMA 20.";
        confidence = 45.0;
      }
    }

    return NextResponse.json({
      status,
      value: Math.round(latestPrice * 100) / 100,
      change: Math.round(dailyChange * 100) / 100,
      ema20: Math.round(ema20 * 100) / 100,
      ema50: Math.round(ema50 * 100) / 100,
      confidence,
      message
    });
  } catch (err: any) {
    console.error("Failed to calculate market regime:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
