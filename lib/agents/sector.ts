/**
 * SectorRotationAgent
 * -------------------
 * Calculates sector-level relative strength, momentum, and rotation signals
 * for all 9 IDX/BEI sectors. Uses representative stocks as proxies for each sector.
 *
 * Sectors follow BEI classification:
 * 1. Financials      (Keuangan)
 * 2. Energy          (Energi)
 * 3. Consumer Staples(Barang Konsumer Primer)
 * 4. Consumer Cyclic (Barang Konsumer Sekunder)
 * 5. Industrials     (Industri)
 * 6. Materials       (Material Dasar)
 * 7. Healthcare      (Kesehatan)
 * 8. Technology      (Teknologi)
 * 9. Infrastructure  (Infrastruktur)
 */

import yahooFinance from "../yahoo";
import { EMA } from "technicalindicators";

// ─── Sector definitions with representative ETF proxies / blue-chips ────────
export const IDX_SECTORS: Record<string, { label: string; emoji: string; color: string; tickers: string[] }> = {
  Financials: {
    label: "Keuangan",
    emoji: "🏦",
    color: "#6366f1",
    tickers: ["BBCA.JK", "BBRI.JK", "BMRI.JK", "BBNI.JK", "BRIS.JK"]
  },
  Energy: {
    label: "Energi",
    emoji: "⚡",
    color: "#f59e0b",
    tickers: ["BYAN.JK", "ADRO.JK", "PTBA.JK", "ITMG.JK", "MEDC.JK"]
  },
  "Consumer Staples": {
    label: "Konsumer Primer",
    emoji: "🛒",
    color: "#10b981",
    tickers: ["ICBP.JK", "UNVR.JK", "MYOR.JK", "SIDO.JK", "INDF.JK"]
  },
  "Consumer Cyclical": {
    label: "Konsumer Sekunder",
    emoji: "🛍️",
    color: "#ec4899",
    tickers: ["MAPI.JK", "ACES.JK", "HERO.JK", "ERAA.JK", "MIDI.JK"]
  },
  Industrials: {
    label: "Industri",
    emoji: "🏭",
    color: "#8b5cf6",
    tickers: ["ASII.JK", "UNTR.JK", "SMGR.JK", "CPIN.JK", "JPFA.JK"]
  },
  Materials: {
    label: "Material Dasar",
    emoji: "⛏️",
    color: "#ef4444",
    tickers: ["ANTM.JK", "MDKA.JK", "INKP.JK", "TKIM.JK", "ESSA.JK"]
  },
  Healthcare: {
    label: "Kesehatan",
    emoji: "💊",
    color: "#14b8a6",
    tickers: ["KLBF.JK", "MIKA.JK", "HEAL.JK", "SOHO.JK", "DVLA.JK"]
  },
  Technology: {
    label: "Teknologi",
    emoji: "💻",
    color: "#0ea5e9",
    tickers: ["GOTO.JK", "EMTK.JK", "BUKA.JK", "MTDL.JK", "MLPT.JK"]
  },
  Infrastructure: {
    label: "Infrastruktur",
    emoji: "📡",
    color: "#f97316",
    tickers: ["TLKM.JK", "EXCL.JK", "ISAT.JK", "PGAS.JK", "JSMR.JK"]
  }
};

// ─── Economic cycle sector rotation (classic model) ──────────────────────────
// Based on the standard economic cycle: Expansion → Peak → Contraction → Trough
export const CYCLE_ROTATION: Record<string, string[]> = {
  "Early Recovery":  ["Financials", "Consumer Cyclical", "Industrials", "Technology"],
  "Mid Expansion":   ["Technology", "Industrials", "Materials", "Energy"],
  "Late Expansion":  ["Energy", "Materials", "Consumer Staples", "Healthcare"],
  "Contraction":     ["Consumer Staples", "Healthcare", "Financials", "Infrastructure"],
};

export interface SectorData {
  sector:         string;
  label:          string;
  emoji:          string;
  color:          string;
  return_1w:      number;  // percentage
  return_1m:      number;
  return_3m:      number;
  rs_vs_ihsg_1m:  number;  // relative strength vs IHSG
  rs_vs_ihsg_3m:  number;
  momentum_score: number;  // 0-100
  trend:          "BULLISH" | "NEUTRAL" | "BEARISH";
  ema_signal:     "ABOVE" | "BELOW";  // sector price vs EMA20
  rotation_phase: "LEADING" | "IMPROVING" | "LAGGING" | "WEAKENING";
  top_stocks:     string[];
}

export interface SectorRotationResult {
  sectors:      SectorData[];
  ihsg_return_1m: number;
  ihsg_return_3m: number;
  cycle_phase:  string;
  leading_sectors:  string[];
  lagging_sectors:  string[];
  top_sector:   string;
  worst_sector: string;
  fetched_at:   string;
}

// ─── Fetch historical prices for a single ticker ────────────────────────────
async function fetchPrices(ticker: string, days: number): Promise<number[]> {
  const end   = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);
  try {
    const hist = await yahooFinance.historical(ticker, {
      period1:  start.toISOString().split("T")[0],
      period2:  end.toISOString().split("T")[0],
      interval: "1d"
    });
    return hist
      .map((h: any) => h.close)
      .filter((v: any): v is number => typeof v === "number" && v > 0);
  } catch {
    return [];
  }
}

// ─── Calculate sector index (equal-weighted average of constituent returns) ──
async function calcSectorReturns(tickers: string[]): Promise<{
  return_1w: number;
  return_1m: number;
  return_3m: number;
  ema_signal: "ABOVE" | "BELOW";
}> {
  const results = await Promise.all(
    tickers.map(async (t) => {
      const prices = await fetchPrices(t, 100);
      if (prices.length < 21) return null;
      const r1w = (prices[prices.length - 1] - prices[Math.max(0, prices.length - 6)])  / prices[Math.max(0, prices.length - 6)];
      const r1m = (prices[prices.length - 1] - prices[Math.max(0, prices.length - 21)]) / prices[Math.max(0, prices.length - 21)];
      const r3m = prices.length >= 63
        ? (prices[prices.length - 1] - prices[Math.max(0, prices.length - 63)]) / prices[Math.max(0, prices.length - 63)]
        : r1m;
      const ema20arr = EMA.calculate({ values: prices, period: 20 });
      const ema20    = ema20arr[ema20arr.length - 1] ?? prices[prices.length - 1];
      const above    = prices[prices.length - 1] > ema20;
      return { r1w, r1m, r3m, above };
    })
  );

  const valid = results.filter(Boolean) as { r1w: number; r1m: number; r3m: number; above: boolean }[];
  if (valid.length === 0) return { return_1w: 0, return_1m: 0, return_3m: 0, ema_signal: "BELOW" };

  const avg = (key: "r1w" | "r1m" | "r3m") =>
    valid.reduce((s, v) => s + v[key], 0) / valid.length;

  const aboveCount = valid.filter((v) => v.above).length;

  return {
    return_1w:  avg("r1w") * 100,
    return_1m:  avg("r1m") * 100,
    return_3m:  avg("r3m") * 100,
    ema_signal: aboveCount > valid.length / 2 ? "ABOVE" : "BELOW"
  };
}

// ─── Momentum score 0-100 from weighted returns ───────────────────────────────
function calcMomentumScore(r1w: number, r1m: number, r3m: number): number {
  // Weighted: 3M=50%, 1M=30%, 1W=20%
  const raw = r3m * 0.5 + r1m * 0.3 + r1w * 0.2;
  // Normalize: ±10% maps to 0-100
  return Math.max(0, Math.min(100, 50 + raw * 5));
}

// ─── Rotation phase based on 1M vs 3M momentum quadrant ──────────────────────
function calcRotationPhase(
  rs_1m: number,
  rs_3m: number
): SectorData["rotation_phase"] {
  if (rs_1m >= 0 && rs_3m >= 0) return "LEADING";
  if (rs_1m >= 0 && rs_3m <  0) return "IMPROVING";
  if (rs_1m <  0 && rs_3m >= 0) return "WEAKENING";
  return "LAGGING";
}

// ─── Detect economic cycle phase from sector momentum pattern ─────────────────
function detectCyclePhase(sectors: SectorData[]): string {
  const byScore = [...sectors].sort((a, b) => b.momentum_score - a.momentum_score);
  const top3    = new Set(byScore.slice(0, 3).map((s) => s.sector));

  for (const [phase, leaders] of Object.entries(CYCLE_ROTATION)) {
    const overlap = leaders.filter((l) => top3.has(l)).length;
    if (overlap >= 2) return phase;
  }
  return "Transition";
}

// ─── Main Agent ──────────────────────────────────────────────────────────────
export class SectorRotationAgent {
  async analyze(): Promise<SectorRotationResult> {
    // 1) Fetch IHSG benchmark returns
    const ihsgPrices = await fetchPrices("^JKSE", 100);
    const ihsgR1m = ihsgPrices.length >= 21
      ? (ihsgPrices[ihsgPrices.length - 1] - ihsgPrices[ihsgPrices.length - 21]) / ihsgPrices[ihsgPrices.length - 21] * 100
      : 0;
    const ihsgR3m = ihsgPrices.length >= 63
      ? (ihsgPrices[ihsgPrices.length - 1] - ihsgPrices[ihsgPrices.length - 63]) / ihsgPrices[ihsgPrices.length - 63] * 100
      : ihsgR1m;

    // 2) Fetch all sectors in parallel (batched 3 at a time to avoid rate limit)
    const sectorKeys   = Object.keys(IDX_SECTORS);
    const sectorResults: SectorData[] = [];

    const BATCH = 3;
    for (let i = 0; i < sectorKeys.length; i += BATCH) {
      const batch = sectorKeys.slice(i, i + BATCH);
      const batchData = await Promise.all(
        batch.map(async (key) => {
          const meta = IDX_SECTORS[key];
          const returns = await calcSectorReturns(meta.tickers);

          const rs_1m = returns.return_1m - ihsgR1m;
          const rs_3m = returns.return_3m - ihsgR3m;
          const ms    = calcMomentumScore(returns.return_1w, returns.return_1m, returns.return_3m);

          const trend: SectorData["trend"] =
            returns.return_1m >= 2 && returns.ema_signal === "ABOVE" ? "BULLISH" :
            returns.return_1m <= -2 || returns.ema_signal === "BELOW"  ? "BEARISH" : "NEUTRAL";

          return {
            sector:         key,
            label:          meta.label,
            emoji:          meta.emoji,
            color:          meta.color,
            return_1w:      Math.round(returns.return_1w  * 100) / 100,
            return_1m:      Math.round(returns.return_1m  * 100) / 100,
            return_3m:      Math.round(returns.return_3m  * 100) / 100,
            rs_vs_ihsg_1m:  Math.round(rs_1m * 100) / 100,
            rs_vs_ihsg_3m:  Math.round(rs_3m * 100) / 100,
            momentum_score: Math.round(ms),
            trend,
            ema_signal:     returns.ema_signal,
            rotation_phase: calcRotationPhase(rs_1m, rs_3m),
            top_stocks:     meta.tickers.slice(0, 3).map((t) => t.replace(".JK", ""))
          } satisfies SectorData;
        })
      );
      sectorResults.push(...batchData);
      if (i + BATCH < sectorKeys.length) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    // 3) Sort by momentum
    sectorResults.sort((a, b) => b.momentum_score - a.momentum_score);

    const leading  = sectorResults.filter((s) => s.rotation_phase === "LEADING").map((s) => s.sector);
    const lagging  = sectorResults.filter((s) => s.rotation_phase === "LAGGING").map((s) => s.sector);
    const phase    = detectCyclePhase(sectorResults);

    return {
      sectors:          sectorResults,
      ihsg_return_1m:   Math.round(ihsgR1m * 100) / 100,
      ihsg_return_3m:   Math.round(ihsgR3m * 100) / 100,
      cycle_phase:      phase,
      leading_sectors:  leading,
      lagging_sectors:  lagging,
      top_sector:       sectorResults[0]?.sector ?? "",
      worst_sector:     sectorResults[sectorResults.length - 1]?.sector ?? "",
      fetched_at:       new Date().toISOString()
    };
  }
}

export const sectorAgent = new SectorRotationAgent();
