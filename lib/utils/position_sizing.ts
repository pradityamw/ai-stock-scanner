/**
 * Position Sizing Calculator
 * --------------------------
 * Two methods:
 *  1. Kelly Criterion (optimal bet sizing based on edge)
 *  2. Fixed % Risk (classic portfolio risk management)
 *
 * Both methods output:
 *  - Recommended lot count
 *  - Capital at risk (Rp)
 *  - Expected value
 *  - Risk/Reward ratio
 */

export interface PositionInput {
  portfolioValue:  number;  // Total modal (Rp)
  entryPrice:      number;  // Harga beli (Rp per lembar)
  stopLoss:        number;  // Stop loss price
  targetPrice:     number;  // Target price
  confidenceScore: number;  // 0-100 from pipeline
  riskPercent?:    number;  // Fixed % risk per trade (default 2%)
}

export interface PositionResult {
  method:           "KELLY" | "FIXED_PCT";
  recommended_lots: number;   // 1 lot = 100 lembar
  shares:           number;   // Jumlah lembar
  capital_used:     number;   // Modal yang digunakan (Rp)
  capital_at_risk:  number;   // Maksimal kerugian jika SL tercapai (Rp)
  potential_profit: number;   // Potensi keuntungan jika TP tercapai (Rp)
  risk_pct_of_port: number;   // % dari portfolio yang dirisikkan
  reward_pct:       number;   // % return potensial dari modal
  risk_reward_ratio: number;  // R/R ratio
  win_prob:         number;   // Estimated win probability (%)
  expected_value:   number;   // Expected Value = (p × win) - (q × loss)
  kelly_fraction:   number;   // Raw Kelly %
  half_kelly:       number;   // Half-Kelly % (recommended)
  verdict:          "STRONG_BUY" | "BUY" | "REDUCE" | "SKIP";
  advice:           string;
}

// ── Kelly Criterion ──────────────────────────────────────────────────────────
function kellyFraction(winProb: number, rrRatio: number): number {
  // Kelly formula: K = (p × b - q) / b
  // p = win probability, q = 1-p, b = reward/risk ratio
  const p = Math.max(0.01, Math.min(0.99, winProb));
  const q = 1 - p;
  const b = Math.max(0.01, rrRatio);
  return Math.max(0, (p * b - q) / b);
}

// ── Main Calculator ───────────────────────────────────────────────────────────
export function calculatePositionSize(input: PositionInput): {
  kelly: PositionResult;
  fixed: PositionResult;
} {
  const {
    portfolioValue,
    entryPrice,
    stopLoss,
    targetPrice,
    confidenceScore,
    riskPercent = 2.0
  } = input;

  // Validate inputs
  if (entryPrice <= 0 || stopLoss >= entryPrice || targetPrice <= entryPrice) {
    const empty: PositionResult = {
      method:            "KELLY",
      recommended_lots:  0,
      shares:            0,
      capital_used:      0,
      capital_at_risk:   0,
      potential_profit:  0,
      risk_pct_of_port:  0,
      reward_pct:        0,
      risk_reward_ratio: 0,
      win_prob:          50,
      expected_value:    0,
      kelly_fraction:    0,
      half_kelly:        0,
      verdict:           "SKIP",
      advice:            "Data harga tidak valid. Pastikan TP > Entry > SL."
    };
    return { kelly: empty, fixed: { ...empty, method: "FIXED_PCT" } };
  }

  // Core metrics
  const riskPerShare   = entryPrice - stopLoss;         // Rp per lembar
  const rewardPerShare = targetPrice - entryPrice;      // Rp per lembar
  const rrRatio        = rewardPerShare / riskPerShare;

  // Win probability from confidence score (map 0-100 → 0.30-0.75)
  const winProb = 0.30 + (confidenceScore / 100) * 0.45;

  // ── Kelly Method ──────────────────────────────────────────────────────────
  const kelly      = kellyFraction(winProb, rrRatio);
  const halfKelly  = kelly / 2;  // Safer: use half-Kelly
  const kellyCapital = portfolioValue * halfKelly;
  const kellyShares  = Math.floor(kellyCapital / entryPrice);
  const kellyLots    = Math.max(0, Math.floor(kellyShares / 100));
  const kellySharesFinal = kellyLots * 100;

  const kellyCapUsed  = kellySharesFinal * entryPrice;
  const kellyAtRisk   = kellySharesFinal * riskPerShare;
  const kellyProfit   = kellySharesFinal * rewardPerShare;
  const kellyEV       = (winProb * kellyProfit) - ((1 - winProb) * kellyAtRisk);
  const kellyRiskPct  = portfolioValue > 0 ? (kellyAtRisk / portfolioValue) * 100 : 0;
  const kellyRewardPct = kellyCapUsed > 0 ? (kellyProfit / kellyCapUsed) * 100 : 0;

  // ── Fixed % Risk Method ───────────────────────────────────────────────────
  const fixedRiskBudget = portfolioValue * (riskPercent / 100);  // Rp risiko
  const fixedShares     = Math.floor(fixedRiskBudget / riskPerShare);
  const fixedLots       = Math.max(0, Math.floor(fixedShares / 100));
  const fixedSharesFinal = fixedLots * 100;

  const fixedCapUsed  = fixedSharesFinal * entryPrice;
  const fixedAtRisk   = fixedSharesFinal * riskPerShare;
  const fixedProfit   = fixedSharesFinal * rewardPerShare;
  const fixedEV       = (winProb * fixedProfit) - ((1 - winProb) * fixedAtRisk);
  const fixedRiskPct  = portfolioValue > 0 ? (fixedAtRisk / portfolioValue) * 100 : 0;
  const fixedRewardPct = fixedCapUsed > 0 ? (fixedProfit / fixedCapUsed) * 100 : 0;

  function getVerdict(lots: number, ev: number, rrR: number, riskPct: number): PositionResult["verdict"] {
    if (lots === 0 || ev < 0 || rrR < 1) return "SKIP";
    if (riskPct > 5) return "REDUCE";
    if (ev > 0 && rrR >= 2 && lots > 0) return "STRONG_BUY";
    return "BUY";
  }

  function getAdvice(verdict: PositionResult["verdict"], lots: number, riskPct: number, rrR: number): string {
    if (verdict === "SKIP")        return `R/R ratio (${rrR.toFixed(2)}) terlalu rendah atau Expected Value negatif. Skip posisi ini.`;
    if (verdict === "REDUCE")      return `Risiko ${riskPct.toFixed(1)}% terlalu besar untuk 1 posisi. Kurangi lot atau naikkan SL.`;
    if (verdict === "STRONG_BUY")  return `Setup sangat baik. ${lots} lot disarankan dengan R/R ${rrR.toFixed(2)}:1. Pastikan diversifikasi max 5 posisi.`;
    return `Setup layak masuk. ${lots} lot dengan risiko terkontrol. Monitor ketat di level SL.`;
  }

  const kellyVerdict = getVerdict(kellyLots, kellyEV, rrRatio, kellyRiskPct);
  const fixedVerdict = getVerdict(fixedLots, fixedEV, rrRatio, fixedRiskPct);

  return {
    kelly: {
      method:            "KELLY",
      recommended_lots:  kellyLots,
      shares:            kellySharesFinal,
      capital_used:      Math.round(kellyCapUsed),
      capital_at_risk:   Math.round(kellyAtRisk),
      potential_profit:  Math.round(kellyProfit),
      risk_pct_of_port:  Math.round(kellyRiskPct * 100) / 100,
      reward_pct:        Math.round(kellyRewardPct * 100) / 100,
      risk_reward_ratio: Math.round(rrRatio * 100) / 100,
      win_prob:          Math.round(winProb * 100),
      expected_value:    Math.round(kellyEV),
      kelly_fraction:    Math.round(kelly * 10000) / 100,
      half_kelly:        Math.round(halfKelly * 10000) / 100,
      verdict:           kellyVerdict,
      advice:            getAdvice(kellyVerdict, kellyLots, kellyRiskPct, rrRatio)
    },
    fixed: {
      method:            "FIXED_PCT",
      recommended_lots:  fixedLots,
      shares:            fixedSharesFinal,
      capital_used:      Math.round(fixedCapUsed),
      capital_at_risk:   Math.round(fixedAtRisk),
      potential_profit:  Math.round(fixedProfit),
      risk_pct_of_port:  Math.round(fixedRiskPct * 100) / 100,
      reward_pct:        Math.round(fixedRewardPct * 100) / 100,
      risk_reward_ratio: Math.round(rrRatio * 100) / 100,
      win_prob:          Math.round(winProb * 100),
      expected_value:    Math.round(fixedEV),
      kelly_fraction:    Math.round(kelly * 10000) / 100,
      half_kelly:        Math.round(halfKelly * 10000) / 100,
      verdict:           fixedVerdict,
      advice:            getAdvice(fixedVerdict, fixedLots, fixedRiskPct, rrRatio)
    }
  };
}

// ── Format helpers ────────────────────────────────────────────────────────────
export function formatRp(val: number): string {
  if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(2)}M`;
  if (val >= 1_000_000)     return `Rp ${(val / 1_000_000).toFixed(2)}Jt`;
  if (val >= 1_000)         return `Rp ${(val / 1_000).toFixed(1)}Rb`;
  return `Rp ${val.toLocaleString("id-ID")}`;
}
