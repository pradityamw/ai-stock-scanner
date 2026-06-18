export interface BandarlogiResult {
  score: number;
  status: "STRONG_ACCUMULATION" | "ACCUMULATION" | "NEUTRAL" | "DISTRIBUTION" | "STRONG_DISTRIBUTION";
  summary: string;
  is_simulated: boolean;
  metrics: {
    accumulation_ratio: number;
    money_flow_multiplier: number;
    obv_score: number;
    cmf_score: number;
    mfi_score: number;
    vwap_score: number;
    vwap_deviation_pct: number;
    volume_spike_mod: number;
    foreign_flow_mod: number;
    price_action_mod: number;
  };
}

export class BandarlogiAnalystAgent {
  analyze(
    ticker: string,
    prices: number[],
    highs: number[],
    lows: number[],
    volumes: number[],
    foreignSignal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN" = "UNKNOWN"
  ): BandarlogiResult {
    try {
      if (!prices || prices.length < 20 || highs.length < 20 || lows.length < 20 || volumes.length < 20) {
        return {
          score: 50.0,
          status: "NEUTRAL",
          summary: "Insufficient data for bandarlogi analysis (min 20 candles required).",
          is_simulated: false,
          metrics: {
            accumulation_ratio: 0,
            money_flow_multiplier: 0,
            obv_score: 50,
            cmf_score: 50,
            mfi_score: 50,
            vwap_score: 50,
            vwap_deviation_pct: 0,
            volume_spike_mod: 0,
            foreign_flow_mod: 0,
            price_action_mod: 0
          }
        };
      }

      const latestClose = prices[prices.length - 1];
      const latestHigh = highs[highs.length - 1];
      const latestLow = lows[lows.length - 1];
      const prevClose = prices[prices.length - 2];
      const price_change_pct = ((latestClose - prevClose) / prevClose) * 100;
      const volume_today = volumes[volumes.length - 1];

      // 1. OBV Score (40% Weight)
      // Calculate OBV
      const obvValues: number[] = [0];
      for (let i = 1; i < prices.length; i++) {
        const prevObv = obvValues[i - 1];
        if (prices[i] > prices[i - 1]) {
          obvValues.push(prevObv + volumes[i]);
        } else if (prices[i] < prices[i - 1]) {
          obvValues.push(prevObv - volumes[i]);
        } else {
          obvValues.push(prevObv);
        }
      }
      // OBV Score = (Number of days OBV increased in last 20 days / 20) * 100
      const obvLookback = Math.min(20, obvValues.length - 1);
      let obvUpDays = 0;
      for (let i = obvValues.length - obvLookback; i < obvValues.length; i++) {
        if (obvValues[i] > obvValues[i - 1]) {
          obvUpDays++;
        }
      }
      const obv_score = Math.round((obvUpDays / obvLookback) * 100);

      // 2. CMF Score (25% Weight)
      // 20-day CMF
      const cmfLookback = Math.min(20, prices.length);
      let mfVolumeSum = 0;
      let totalVolumeSum = 0;
      let latestMultiplier = 0;

      for (let i = prices.length - cmfLookback; i < prices.length; i++) {
        const h = highs[i], l = lows[i], c = prices[i], v = volumes[i];
        const spread = h - l;
        const multiplier = spread > 0 ? ((c - l) - (h - c)) / spread : 0;
        if (i === prices.length - 1) {
          latestMultiplier = multiplier;
        }
        mfVolumeSum += multiplier * v;
        totalVolumeSum += v;
      }
      const cmf = totalVolumeSum > 0 ? mfVolumeSum / totalVolumeSum : 0;
      const cmf_score = Math.round(Math.max(0, Math.min(100, 50 + cmf * 200)));

      // 3. MFI Score (20% Weight)
      // Use simple 14-day MFI calculation:
      let posFlow = 0, negFlow = 0;
      const mfiLookback = Math.min(14, prices.length - 1);
      for (let i = prices.length - mfiLookback; i < prices.length; i++) {
        const tpToday = (highs[i] + lows[i] + prices[i]) / 3;
        const tpPrev = (highs[i - 1] + lows[i - 1] + prices[i - 1]) / 3;
        const rawFlow = tpToday * volumes[i];
        if (tpToday > tpPrev) posFlow += rawFlow;
        else if (tpToday < tpPrev) negFlow += rawFlow;
      }
      const mfi = negFlow === 0 ? 100 : 100 - (100 / (1 + (posFlow / negFlow)));
      const mfi_score = Math.round(mfi);

      // 4. VWAP Deviation Score (15% Weight)
      // Calculate 20-day VWAP
      let tpVolSum = 0, volSum = 0;
      const vwapLookback = Math.min(20, prices.length);
      for (let i = prices.length - vwapLookback; i < prices.length; i++) {
        const tp = (highs[i] + lows[i] + prices[i]) / 3;
        tpVolSum += tp * volumes[i];
        volSum += volumes[i];
      }
      const vwap = volSum > 0 ? tpVolSum / volSum : latestClose;
      const vwap_deviation_pct = ((latestClose - vwap) / vwap) * 100;
      const vwap_score = Math.round(Math.max(0, Math.min(100, 50 + vwap_deviation_pct * 10)));

      // Base Weighted Score
      let score = (obv_score * 0.40) + (cmf_score * 0.25) + (mfi_score * 0.20) + (vwap_score * 0.15);

      // Modifiers
      // A. Volume Spike (+/- 10)
      const volSlice = volumes.slice(-21, -1);
      const avgVolume20d = volSlice.reduce((a, b) => a + b, 0) / (volSlice.length || 1);
      const relativeVolume = avgVolume20d > 0 ? volume_today / avgVolume20d : 1.0;
      
      let volume_spike_mod = 0;
      if (relativeVolume > 2.0) {
        volume_spike_mod = price_change_pct > 0 ? 10 : -10;
      }

      // B. Foreign Flow (+/- 10)
      let foreign_flow_mod = 0;
      if (foreignSignal === "BUY") {
        foreign_flow_mod = 10;
      } else if (foreignSignal === "SELL") {
        foreign_flow_mod = -10;
      }

      // C. Price Action (+/- 10)
      let price_action_mod = 0;
      // Close in top 25% of range
      const dailyRange = latestHigh - latestLow;
      if (dailyRange > 0 && (latestClose - latestLow) / dailyRange >= 0.75) {
        price_action_mod += 5;
      }
      // Price above EMA20 (approximation using SMA20)
      const sum20 = prices.slice(-20).reduce((a, b) => a + b, 0);
      const sma20 = sum20 / Math.min(20, prices.length);
      if (latestClose > sma20) {
        price_action_mod += 5;
      }

      // Apply modifiers
      score += volume_spike_mod + foreign_flow_mod + price_action_mod;
      score = Math.max(5, Math.min(95, score));
      score = Math.round(score * 10) / 10;

      // Status mapping
      let status: BandarlogiResult["status"] = "NEUTRAL";
      let summary = "Volume transaksi stabil, tidak terlihat akumulasi maupun distribusi signifikan dari bandar.";

      if (score >= 80) {
        status = "STRONG_ACCUMULATION";
        summary = "Terdeteksi akumulasi sangat kuat oleh investor institusi dan bandar besar didukung volume transaksi yang masif.";
      } else if (score >= 60) {
        status = "ACCUMULATION";
        summary = "Terdeteksi akumulasi sedang. Aliran dana pintar (smart money) mulai masuk mengumpulkan barang.";
      } else if (score >= 40) {
        status = "NEUTRAL";
        summary = "Kondisi netral. Distribusi dan akumulasi terpantau seimbang tanpa dominasi pihak manapun.";
      } else if (score >= 20) {
        status = "DISTRIBUTION";
        summary = "Terdeteksi distribusi sedang. Investor besar terpantau melakukan aksi jual secara bertahap.";
      } else {
        status = "STRONG_DISTRIBUTION";
        summary = "Terdeteksi distribusi sangat kuat. Bandar besar melepas kepemilikan saham secara masif, waspadai penurunan lebih lanjut.";
      }

      return {
        score,
        status,
        summary,
        is_simulated: false,
        metrics: {
          accumulation_ratio: Math.round(cmf * 10000) / 10000,
          money_flow_multiplier: Math.round(latestMultiplier * 100) / 100,
          obv_score,
          cmf_score,
          mfi_score,
          vwap_score,
          vwap_deviation_pct: Math.round(vwap_deviation_pct * 100) / 100,
          volume_spike_mod,
          foreign_flow_mod,
          price_action_mod
        }
      };

    } catch (e: any) {
      console.error("Error in bandarlogi calculation:", e);
      return {
        score: 50.0,
        status: "NEUTRAL",
        summary: `Analysis failed: ${e.message}`,
        is_simulated: false,
        metrics: {
          accumulation_ratio: 0,
          money_flow_multiplier: 0,
          obv_score: 50,
          cmf_score: 50,
          mfi_score: 50,
          vwap_score: 50,
          vwap_deviation_pct: 0,
          volume_spike_mod: 0,
          foreign_flow_mod: 0,
          price_action_mod: 0
        }
      };
    }
  }
}

export default BandarlogiAnalystAgent;
