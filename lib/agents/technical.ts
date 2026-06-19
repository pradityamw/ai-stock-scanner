import { EMA, RSI, MACD, BollingerBands, ATR, ADX } from "technicalindicators";

export interface TechnicalResult {
  score: number;
  summary: string;
  indicators: {
    ema20: number;
    ema50: number;
    ema200: number;
    rsi: number;
    stoch_rsi: number;
    macd: number;
    macd_signal: number;
    macd_diff: number;
    adx: number;
    bb_high: number;
    bb_low: number;
    bb_mid: number;
    atr: number;
    vwap: number;
    support: number;
    resistance: number;
    trend_strength: "STRONG" | "MODERATE" | "WEAK" | "SIDEWAYS";
    relative_strength_1w?: number;
    relative_strength_1m?: number;
    weekly_trend?: "BULLISH" | "BEARISH" | "NEUTRAL";
    entry_timing_score?: number;
    entry_timing_status?: "EARLY" | "OPTIMAL" | "WAIT PULLBACK" | "CHASING";
  };
}

/** Result from 1h chart analysis — used exclusively for INTRADAY scoring */
export interface HourlyTechnicalResult {
  score: number;             // 0–100 hourly technical score
  volumeSurge: boolean;      // last candle volume > 1.5× avg5h
  priceMomentum: boolean;    // price above 8-period SMA
  hourlyRsi: number;         // RSI(14) on 1h data
  hourlyMacdBull: boolean;   // MACD histogram positive
  hourlyAdxTrend: string;    // STRONG / MODERATE / WEAK / SIDEWAYS
  atrExtension: number;      // how many ATRs price moved in last candle
  summary: string;
}

// ---------------------------------------------------------------------------
// Calculate Weekly Trend Confirmation using Weekly EMA
// ---------------------------------------------------------------------------
function calcWeeklyEMA(dailyPrices: number[]): { weeklyEMA10: number; weeklyEMA20: number; latestWeeklyClose: number } {
  const weeklyCloses: number[] = [];
  for (let i = dailyPrices.length - 1; i >= 0; i -= 5) {
    weeklyCloses.unshift(dailyPrices[i]);
  }

  const latestWeeklyClose = weeklyCloses[weeklyCloses.length - 1] ?? 0;
  if (weeklyCloses.length < 20) {
    return { weeklyEMA10: latestWeeklyClose, weeklyEMA20: latestWeeklyClose, latestWeeklyClose };
  }

  const wEma10Arr = EMA.calculate({ values: weeklyCloses, period: 10 });
  const wEma20Arr = EMA.calculate({ values: weeklyCloses, period: 20 });

  const weeklyEMA10 = wEma10Arr[wEma10Arr.length - 1] ?? latestWeeklyClose;
  const weeklyEMA20 = wEma20Arr[wEma20Arr.length - 1] ?? latestWeeklyClose;

  return { weeklyEMA10, weeklyEMA20, latestWeeklyClose };
}

// ---------------------------------------------------------------------------
// Stochastic RSI — more responsive than plain RSI for entry timing
// ---------------------------------------------------------------------------
function calcStochRSI(prices: number[], rsiPeriod = 14, stochPeriod = 14): number {
  const rsiArr = RSI.calculate({ values: prices, period: rsiPeriod });
  if (rsiArr.length < stochPeriod) return 50;
  const window = rsiArr.slice(-stochPeriod);
  const minRSI  = Math.min(...window);
  const maxRSI  = Math.max(...window);
  if (maxRSI === minRSI) return 50;
  return ((rsiArr[rsiArr.length - 1] - minRSI) / (maxRSI - minRSI)) * 100;
}

// ---------------------------------------------------------------------------
// Volume-Weighted RSI proxy — RSI on (price × volume) normalised
// ---------------------------------------------------------------------------
function calcVWRSI(prices: number[], volumes: number[], period = 14): number {
  const totalVol = volumes.slice(-period).reduce((a, b) => a + b, 0) || 1;
  // Weighted price series
  const wpSeries = prices.map((p, i) => p * (volumes[i] / totalVol));
  const rsiArr = RSI.calculate({ values: wpSeries, period });
  return rsiArr[rsiArr.length - 1] ?? 50;
}

export class TechnicalAnalystAgent {
  analyze(
    ticker: string,
    prices: number[],
    highs: number[],
    lows: number[],
    volumes: number[],
    ihsg1wReturn?: number,
    ihsg1mReturn?: number
  ): TechnicalResult {
    try {
      if (!prices || prices.length < 20) {
        return this.defaultResult();
      }

      const latestClose = prices[prices.length - 1];

      // ── Moving Averages ──────────────────────────────────────────────────
      const ema20Arr  = EMA.calculate({ values: prices, period: 20 });
      const ema50Arr  = prices.length >= 50  ? EMA.calculate({ values: prices, period: 50 })  : ema20Arr;
      const ema200Arr = prices.length >= 200 ? EMA.calculate({ values: prices, period: 200 }) : ema50Arr;

      const ema20  = ema20Arr[ema20Arr.length - 1]   || latestClose;
      const ema50  = ema50Arr[ema50Arr.length - 1]   || latestClose;
      const ema200 = ema200Arr[ema200Arr.length - 1] || latestClose;

      // ── RSI (14) ─────────────────────────────────────────────────────────
      const rsiArr = RSI.calculate({ values: prices, period: 14 });
      const rsi    = rsiArr[rsiArr.length - 1] ?? 50;

      // ── Stochastic RSI ────────────────────────────────────────────────────
      const stoch_rsi = calcStochRSI(prices);

      // ── Volume-Weighted RSI ───────────────────────────────────────────────
      const vw_rsi = calcVWRSI(prices, volumes);

      // ── MACD (12/26/9) ───────────────────────────────────────────────────
      const macdArr    = MACD.calculate({ values: prices, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, SimpleMAOscillator: false, SimpleMASignal: false });
      const macdLatest = macdArr[macdArr.length - 1];
      const macd       = macdLatest?.MACD      ?? 0;
      const macd_signal = macdLatest?.signal   ?? 0;
      const macd_diff  = macdLatest?.histogram ?? 0;

      // ── Bollinger Bands ──────────────────────────────────────────────────
      const bbArr    = BollingerBands.calculate({ values: prices, period: 20, stdDev: 2 });
      const bbLatest = bbArr[bbArr.length - 1];
      const bb_high  = bbLatest?.upper  ?? latestClose;
      const bb_low   = bbLatest?.lower  ?? latestClose;
      const bb_mid   = bbLatest?.middle ?? latestClose;

      // ── ATR (14) ─────────────────────────────────────────────────────────
      const atrArr = ATR.calculate({ high: highs, low: lows, close: prices, period: 14 });
      const atr    = atrArr[atrArr.length - 1] ?? 0;

      // ── ADX (14) — Trend strength ─────────────────────────────────────────
      let adx = 20; // default: no clear trend
      try {
        if (highs.length >= 15 && lows.length >= 15 && prices.length >= 15) {
          const adxArr = ADX.calculate({ high: highs, low: lows, close: prices, period: 14 });
          adx = adxArr[adxArr.length - 1]?.adx ?? 20;
        }
      } catch (_) { /* ADX calculation can fail on short series */ }

      const trend_strength: "STRONG" | "MODERATE" | "WEAK" | "SIDEWAYS" =
        adx >= 35 ? "STRONG" :
        adx >= 25 ? "MODERATE" :
        adx >= 20 ? "WEAK" :
        "SIDEWAYS";

      // ── VWAP Approximation (20-day rolling) ──────────────────────────────
      let typicalPriceSum = 0, volumeSum = 0;
      for (let i = Math.max(0, prices.length - 20); i < prices.length; i++) {
        const tp = (highs[i] + lows[i] + prices[i]) / 3;
        typicalPriceSum += tp * volumes[i];
        volumeSum += volumes[i];
      }
      const vwap = volumeSum > 0 ? typicalPriceSum / volumeSum : latestClose;

      // ── Support & Resistance (60-day) ────────────────────────────────────
      const lookbackSR = Math.min(60, prices.length);
      const support    = Math.min(...lows.slice(-lookbackSR));
      const highSlice  = highs.slice(-lookbackSR, -2);
      const resistance = highSlice.length > 0 ? Math.max(...highSlice) : latestClose;

      // ── Relative Strength vs IHSG ─────────────────────────────────────────
      let relative_strength_1w = 0;
      let relative_strength_1m = 0;

      if (ihsg1wReturn !== undefined && ihsg1mReturn !== undefined && prices.length >= 21) {
        const stock1w = (prices[prices.length - 1] - prices[prices.length - 6]) / prices[prices.length - 6];
        const stock1m = (prices[prices.length - 1] - prices[prices.length - 21]) / prices[prices.length - 21];
        relative_strength_1w = stock1w - ihsg1wReturn;
        relative_strength_1m = stock1m - ihsg1mReturn;
      }

      // ── Weekly Trend Confirmation ────────────────────────────────────────
      const { weeklyEMA10, weeklyEMA20, latestWeeklyClose } = calcWeeklyEMA(prices);
      let weekly_trend: "BULLISH" | "BEARISH" | "NEUTRAL" = "NEUTRAL";
      if (latestWeeklyClose > weeklyEMA10 && weeklyEMA10 > weeklyEMA20) {
        weekly_trend = "BULLISH";
      } else if (latestWeeklyClose < weeklyEMA10 && weeklyEMA10 < weeklyEMA20) {
        weekly_trend = "BEARISH";
      }

      // ════════════════════════════════════════════════════════════════════
      // SCORING LOGIC
      // ════════════════════════════════════════════════════════════════════
      let score = 50.0;

      // ── 1. Trend (EMA alignment) — up to ±30 ────────────────────────────
      if (latestClose > ema20)  score += 7;
      if (latestClose > ema50)  score += 8;
      if (latestClose > ema200) score += 7;
      if (ema20 > ema50 && ema50 > ema200) score += 8; // Golden alignment

      // ── 2. ADX trend strength modifier ──────────────────────────────────
      if (trend_strength === "STRONG")   score += 10;
      else if (trend_strength === "MODERATE") score += 5;
      else if (trend_strength === "SIDEWAYS") score -= 10; // Sideways = unreliable

      // ── 3. RSI (use average of plain RSI + StochRSI for more nuance) ─────
      const blendedRSI = (rsi * 0.5) + (stoch_rsi * 0.3) + (vw_rsi * 0.2);
      if (blendedRSI >= 30 && blendedRSI <= 60) score += 5;  // Sweet spot
      else if (blendedRSI < 30)  score += 12; // Oversold — bounce opportunity
      else if (blendedRSI < 20)  score += 5;  // Extremely oversold — add more
      else if (blendedRSI > 80)  score -= 12; // Severely overbought
      else if (blendedRSI > 70)  score -= 7;  // Overbought

      // ── 4. MACD histogram direction ──────────────────────────────────────
      if (macd_diff > 0) {
        // Positive and rising = strong signal
        const prevMacdLatest = macdArr[macdArr.length - 2];
        const prevHist = prevMacdLatest?.histogram ?? 0;
        score += macd_diff > prevHist ? 12 : 8; // Rising vs flat positive
      } else {
        score -= 8; // Negative histogram
      }

      // ── 5. VWAP position ─────────────────────────────────────────────────
      if (latestClose > vwap)        score += 8;
      else if (latestClose < vwap)   score -= 5;

      // ── 6. Bollinger Band position ───────────────────────────────────────
      const bbRange = bb_high - bb_low;
      const bbPos   = bbRange > 0 ? (latestClose - bb_low) / bbRange : 0.5;
      if (bbPos <= 0.2)       score += 12; // Near lower band = oversold bounce
      else if (bbPos >= 0.9)  score -= 10; // Near upper band = overbought
      else if (bbPos >= 0.4 && bbPos <= 0.65) score += 5; // Middle zone

      // ── 7. Relative Strength Score Modifier ──────────────────────────────────
      if (relative_strength_1m > 0.05)       score += 6;  // Outperforming by > 5%
      else if (relative_strength_1m < -0.05)  score -= 6;  // Underperforming by > 5%

      // ── 8. Weekly Trend Score Modifier ────────────────────────────────────
      if (weekly_trend === "BULLISH")        score += 8;
      else if (weekly_trend === "BEARISH")   score -= 8;

      score = Math.max(0, Math.min(100, score));

      // ── Summary ───────────────────────────────────────────────────────────
      let summary = "Neutral technical setup.";
      if (score >= 78) {
        summary = `Strong bullish setup (ADX: ${adx.toFixed(0)}, StochRSI: ${stoch_rsi.toFixed(0)}). Trend is ${trend_strength.toLowerCase()} with momentum confirmation.`;
      } else if (score >= 62) {
        summary = `Moderately bullish. Price above key EMAs with ${trend_strength.toLowerCase()} trend strength. Watch for volume confirmation.`;
      } else if (score >= 45) {
        summary = trend_strength === "SIDEWAYS"
          ? "Sideways market (ADX < 20). Avoid momentum plays, wait for breakout or range trade."
          : "Neutral setup. Mixed signals — no dominant trend direction confirmed.";
      } else {
        summary = `Bearish setup. Price below key moving averages with ${trend_strength.toLowerCase()} downtrend. High risk entry.`;
      }

      if (weekly_trend === "BULLISH") {
        summary += " Weekly trend is bullish (aligned).";
      } else if (weekly_trend === "BEARISH") {
        summary += " Weekly trend is bearish (divergent risk).";
      }

      // ── Entry Timing Score Calculation ──────────────────────────────────────
      // 1. RSI Score (25%)
      let rsi_score = 50;
      if (rsi >= 40 && rsi <= 65) rsi_score = 100;
      else if (rsi > 65 && rsi <= 75) rsi_score = 70;
      else if (rsi > 75 && rsi <= 80) rsi_score = 40;
      else if (rsi > 80) rsi_score = 10;
      else if (rsi < 35) rsi_score = 60;
      else if (rsi >= 35 && rsi < 40) rsi_score = 80;

      // 2. Distance From VWAP Score (25%)
      const vwap_dist_pct = Math.abs(latestClose - vwap) / (vwap || 1) * 100;
      let vwap_score = 10;
      if (vwap_dist_pct <= 2) vwap_score = 100;
      else if (vwap_dist_pct > 2 && vwap_dist_pct <= 5) vwap_score = 70;
      else if (vwap_dist_pct > 5 && vwap_dist_pct <= 8) vwap_score = 40;
      else vwap_score = 10;

      // 3. Bollinger Position Score (20%)
      const bbRangeLocal = bb_high - bb_low;
      const percent_b = bbRangeLocal > 0 ? (latestClose - bb_low) / bbRangeLocal : 0.5;
      let bb_score = 50;
      if (percent_b >= 0.35 && percent_b <= 0.65) bb_score = 100;
      else if (percent_b < 0.35) bb_score = 80;
      else if (percent_b > 0.65 && percent_b <= 1.0) bb_score = 40;
      else if (percent_b > 1.0) bb_score = 20;

      // 4. ATR Extension Score (15%)
      const prev_close = prices[prices.length - 2] ?? latestClose;
      const extension = atr > 0 ? Math.abs(latestClose - prev_close) / atr : 0;
      let atr_score = 10;
      if (extension < 0.8) atr_score = 100;
      else if (extension >= 0.8 && extension <= 1.5) atr_score = 70;
      else if (extension > 1.5 && extension <= 2.0) atr_score = 40;
      else atr_score = 10;

      // 5. Volume Confirmation Score (15%)
      const volume_today = volumes[volumes.length - 1] ?? 0;
      const volSliceLocal = volumes.slice(-21, -1);
      const avg_vol_20d = volSliceLocal.reduce((a, b) => a + b, 0) / (volSliceLocal.length || 1);
      const volume_ratio = avg_vol_20d > 0 ? volume_today / avg_vol_20d : 1.0;
      let volume_score = 20;
      if (volume_ratio >= 2.0) volume_score = 100;
      else if (volume_ratio >= 1.5) volume_score = 80;
      else if (volume_ratio >= 1.0) volume_score = 60;
      else volume_score = 20;

      const entry_timing_score = Math.round((rsi_score * 0.25) + (vwap_score * 0.25) + (bb_score * 0.20) + (atr_score * 0.15) + (volume_score * 0.15));

      let entry_timing_status: TechnicalResult["indicators"]["entry_timing_status"] = "WAIT PULLBACK";
      if (entry_timing_score >= 80) entry_timing_status = "OPTIMAL";
      else if (entry_timing_score >= 60) entry_timing_status = "EARLY";
      else if (entry_timing_score >= 40) entry_timing_status = "WAIT PULLBACK";
      else entry_timing_status = "CHASING";

      return {
        score: Math.round(score * 100) / 100,
        summary,
        indicators: {
          ema20:    Math.round(ema20 * 100) / 100,
          ema50:    Math.round(ema50 * 100) / 100,
          ema200:   Math.round(ema200 * 100) / 100,
          rsi:      Math.round(rsi * 100) / 100,
          stoch_rsi: Math.round(stoch_rsi * 100) / 100,
          macd:     Math.round(macd * 10000) / 10000,
          macd_signal: Math.round(macd_signal * 10000) / 10000,
          macd_diff:   Math.round(macd_diff * 10000) / 10000,
          adx:      Math.round(adx * 100) / 100,
          bb_high:  Math.round(bb_high * 100) / 100,
          bb_low:   Math.round(bb_low * 100) / 100,
          bb_mid:   Math.round(bb_mid * 100) / 100,
          atr:      Math.round(atr * 100) / 100,
          vwap:     Math.round(vwap * 100) / 100,
          support:  Math.round(support * 100) / 100,
          resistance: Math.round(resistance * 100) / 100,
          trend_strength,
          relative_strength_1w: Math.round(relative_strength_1w * 10000) / 10000,
          relative_strength_1m: Math.round(relative_strength_1m * 10000) / 10000,
          weekly_trend,
          entry_timing_score,
          entry_timing_status
        },
      };

    } catch (e: any) {
      console.error(`TechnicalAnalyst error for ${ticker}:`, e);
      return this.defaultResult();
    }
  }

  private defaultResult(): TechnicalResult {
    return {
      score: 50,
      summary: "Insufficient data for technical analysis.",
      indicators: {
        ema20: 0, ema50: 0, ema200: 0,
        rsi: 50, stoch_rsi: 50,
        macd: 0, macd_signal: 0, macd_diff: 0,
        adx: 20,
        bb_high: 0, bb_low: 0, bb_mid: 0,
        atr: 0, vwap: 0,
        support: 0, resistance: 0,
        trend_strength: "SIDEWAYS",
        entry_timing_score: 50,
        entry_timing_status: "WAIT PULLBACK"
      },
    };
  }

  // -------------------------------------------------------------------------
  // analyzeHourly — Proper 1h chart scoring for INTRADAY candidates
  // Called UPFRONT in pipeline.ts before daily analysis to gate intraday picks.
  // Returns a numeric score 0-100 (replaces old binary verifyIntradayHourly).
  // -------------------------------------------------------------------------
  analyzeHourly(
    prices:  number[],
    highs:   number[],
    lows:    number[],
    volumes: number[]
  ): HourlyTechnicalResult {
    const defaultHourly: HourlyTechnicalResult = {
      score: 50,
      volumeSurge: false,
      priceMomentum: false,
      hourlyRsi: 50,
      hourlyMacdBull: false,
      hourlyAdxTrend: "SIDEWAYS",
      atrExtension: 0,
      summary: "Insufficient hourly data.",
    };

    if (!prices || prices.length < 14) return defaultHourly;

    try {
      const n = prices.length;
      const lastClose  = prices[n - 1];
      const prevClose  = prices[n - 2];
      const lastVolume = volumes[n - 1];

      // ── Volume Surge: last candle vs 5-period avg ─────────────────────────
      const prev5Vol   = volumes.slice(-6, -1);
      const avgVol5    = prev5Vol.reduce((a, b) => a + b, 0) / (prev5Vol.length || 1);
      const volumeSurge = avgVol5 > 0 && lastVolume > avgVol5 * 1.5;

      // ── Price Momentum: above 8-period SMA ───────────────────────────────
      const sma8Arr    = prices.slice(-8);
      const sma8       = sma8Arr.reduce((a, b) => a + b, 0) / (sma8Arr.length || 1);
      const priceMomentum = lastClose > sma8;

      // ── Hourly RSI(14) ────────────────────────────────────────────────────
      const rsiArr     = RSI.calculate({ values: prices, period: 14 });
      const hourlyRsi  = rsiArr.length > 0 ? rsiArr[rsiArr.length - 1] : 50;

      // ── Hourly MACD(5,13,5) — faster params for 1h ───────────────────────
      let hourlyMacdBull = false;
      if (prices.length >= 20) {
        const macdArr = MACD.calculate({
          values:           prices,
          fastPeriod:       5,
          slowPeriod:       13,
          signalPeriod:     5,
          SimpleMAOscillator: false,
          SimpleMASignal:     false,
        });
        if (macdArr.length > 0) {
          const last = macdArr[macdArr.length - 1];
          hourlyMacdBull = (last.histogram ?? 0) > 0;
        }
      }

      // ── Hourly ADX(7) — shorter period for 1h ────────────────────────────
      let hourlyAdxTrend = "SIDEWAYS";
      if (prices.length >= 10 && highs.length >= 10 && lows.length >= 10) {
        const adxArr = ADX.calculate({
          close:  prices.slice(-24),
          high:   highs.slice(-24),
          low:    lows.slice(-24),
          period: 7,
        });
        if (adxArr.length > 0) {
          const adxVal = adxArr[adxArr.length - 1].adx ?? 0;
          hourlyAdxTrend =
            adxVal >= 30 ? "STRONG" :
            adxVal >= 20 ? "MODERATE" :
            adxVal >= 14 ? "WEAK" : "SIDEWAYS";
        }
      }

      // ── ATR Extension: how many hourly ATRs moved in last candle ──────────
      let atrExtension = 0;
      if (prices.length >= 14) {
        const atrArr = ATR.calculate({ close: prices, high: highs, low: lows, period: 7 });
        const atrVal = atrArr.length > 0 ? atrArr[atrArr.length - 1] : 0;
        const lastMove = Math.abs(lastClose - prevClose);
        atrExtension = atrVal > 0 ? Math.round((lastMove / atrVal) * 100) / 100 : 0;
      }

      // ── Score Aggregation ─────────────────────────────────────────────────
      let score = 40.0; // base

      // Volume surge: strong intraday signal
      if (volumeSurge)     score += 20;

      // RSI zone
      if (hourlyRsi >= 55 && hourlyRsi <= 70) score += 15; // bullish momentum, not overbought
      else if (hourlyRsi > 70)                score -= 5;  // overbought
      else if (hourlyRsi < 35)                score -= 10; // oversold/weak

      // Price above SMA8
      if (priceMomentum)   score += 10;

      // MACD bull
      if (hourlyMacdBull)  score += 10;

      // ADX trend
      if      (hourlyAdxTrend === "STRONG")   score += 10;
      else if (hourlyAdxTrend === "MODERATE") score += 5;
      else if (hourlyAdxTrend === "SIDEWAYS") score -= 10;

      // ATR Extension penalty (chasing if too extended)
      if (atrExtension > 3.0) score -= 15; // price moved too far, risky entry
      else if (atrExtension > 2.0) score -= 5;

      score = Math.max(0, Math.min(100, score));

      const signals: string[] = [];
      if (volumeSurge)       signals.push("Volume surge");
      if (priceMomentum)     signals.push("Price above SMA8");
      if (hourlyMacdBull)    signals.push("MACD bull");
      if (hourlyRsi >= 55 && hourlyRsi <= 70) signals.push(`RSI ${hourlyRsi.toFixed(0)} momentum`);
      if (hourlyAdxTrend !== "SIDEWAYS") signals.push(`ADX ${hourlyAdxTrend}`);

      return {
        score: Math.round(score * 100) / 100,
        volumeSurge,
        priceMomentum,
        hourlyRsi: Math.round(hourlyRsi * 100) / 100,
        hourlyMacdBull,
        hourlyAdxTrend,
        atrExtension,
        summary: signals.length > 0
          ? `Intraday momentum: ${signals.join(", ")}.`
          : "Hourly chart sideways — no clear intraday trigger.",
      };
    } catch (e) {
      console.warn("[Technical] analyzeHourly failed:", e);
      return defaultHourly;
    }
  }
}
