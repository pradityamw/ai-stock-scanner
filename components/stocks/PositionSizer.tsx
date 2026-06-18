"use client";

import React, { useState, useMemo } from "react";
import { calculatePositionSize, formatRp, PositionInput } from "@/lib/utils/position_sizing";
import {
  Calculator,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Zap,
  DollarSign,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

interface PositionSizerProps {
  entryPrice:      number;
  stopLoss:        number;
  targetPrice:     number;
  confidenceScore: number;
  ticker:          string;
}

const VERDICT_META = {
  STRONG_BUY: { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: CheckCircle2,  label: "STRONG BUY"  },
  BUY:        { color: "text-sky-400",     bg: "bg-sky-500/10",     border: "border-sky-500/30",     icon: TrendingUp,    label: "BUY"         },
  REDUCE:     { color: "text-amber-400",   bg: "bg-amber-500/10",   border: "border-amber-500/30",   icon: MinusCircle,   label: "REDUCE SIZE" },
  SKIP:       { color: "text-rose-400",    bg: "bg-rose-500/10",    border: "border-rose-500/30",    icon: XCircle,       label: "SKIP"        },
};

function StatBox({ label, value, sub, color = "text-slate-200" }: {
  label: string; value: string; sub?: string; color?: string;
}) {
  return (
    <div className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04] space-y-0.5">
      <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`text-sm font-black font-mono ${color}`}>{value}</div>
      {sub && <div className="text-[9px] text-slate-600">{sub}</div>}
    </div>
  );
}

export function PositionSizer({ entryPrice, stopLoss, targetPrice, confidenceScore, ticker }: PositionSizerProps) {
  const [portfolio, setPortfolio]   = useState(50_000_000);   // Rp 50 juta default
  const [riskPct, setRiskPct]       = useState(2.0);
  const [method, setMethod]         = useState<"kelly" | "fixed">("fixed");
  const [expanded, setExpanded]     = useState(true);

  const result = useMemo(() => {
    if (!entryPrice || !stopLoss || !targetPrice) return null;
    const input: PositionInput = {
      portfolioValue:  portfolio,
      entryPrice,
      stopLoss,
      targetPrice,
      confidenceScore,
      riskPercent:     riskPct
    };
    return calculatePositionSize(input);
  }, [portfolio, riskPct, entryPrice, stopLoss, targetPrice, confidenceScore]);

  const active = result ? (method === "kelly" ? result.kelly : result.fixed) : null;
  const vMeta  = active ? VERDICT_META[active.verdict] : null;
  const VIcon  = vMeta?.icon ?? Calculator;

  const rrRatio = entryPrice > 0 && stopLoss < entryPrice && targetPrice > entryPrice
    ? ((targetPrice - entryPrice) / (entryPrice - stopLoss)).toFixed(2)
    : "N/A";

  return (
    <div className="bg-white/[0.02] rounded-2xl border border-white/[0.05] overflow-hidden">
      {/* Header — clickable to expand/collapse */}
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-all"
      >
        <div className="flex items-center gap-2.5">
          <Calculator size={15} className="text-indigo-400" />
          <span className="text-xs font-bold uppercase tracking-widest text-slate-300">
            Position Sizing Calculator
          </span>
          <span className="text-[9px] font-semibold px-2 py-0.5 rounded bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            Kelly + Fixed %
          </span>
        </div>
        {expanded ? <ChevronUp size={14} className="text-slate-500" /> : <ChevronDown size={14} className="text-slate-500" />}
      </button>

      {expanded && (
        <div className="px-5 pb-5 space-y-5 border-t border-white/[0.04]">
          {/* Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
            {/* Portfolio value */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Total Modal (Rp)
              </label>
              <div className="flex gap-2 flex-wrap">
                {[10_000_000, 50_000_000, 100_000_000, 500_000_000].map((v) => (
                  <button
                    key={v}
                    onClick={() => setPortfolio(v)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                      portfolio === v
                        ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300"
                        : "bg-white/[0.02] border-white/[0.06] text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {v >= 1_000_000 ? `${v / 1_000_000}Jt` : `${v / 1_000}Rb`}
                  </button>
                ))}
              </div>
              <input
                type="number"
                value={portfolio}
                onChange={(e) => setPortfolio(Number(e.target.value))}
                className="w-full bg-white/[0.02] border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-indigo-500/40"
                placeholder="50000000"
              />
            </div>

            {/* Risk % + Method */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Risiko per Trade (%) &amp; Metode
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 5].map((v) => (
                  <button
                    key={v}
                    onClick={() => setRiskPct(v)}
                    className={`flex-1 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                      riskPct === v
                        ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                        : "bg-white/[0.02] border-white/[0.06] text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {v}%
                  </button>
                ))}
              </div>
              {/* Method toggle */}
              <div className="flex gap-2 pt-1">
                {(["kelly", "fixed"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border transition-all ${
                      method === m
                        ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
                        : "bg-white/[0.02] border-white/[0.06] text-slate-500 hover:text-slate-300"
                    }`}
                  >
                    {m === "kelly" ? "½ Kelly" : "Fixed %"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Price context */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-rose-500/5 p-2 rounded-xl border border-rose-500/10">
              <div className="text-[8px] font-bold text-slate-500 uppercase">Stop Loss</div>
              <div className="text-xs font-black font-mono text-rose-400">{formatRp(stopLoss)}</div>
            </div>
            <div className="bg-white/[0.02] p-2 rounded-xl border border-white/[0.04]">
              <div className="text-[8px] font-bold text-slate-500 uppercase">Entry</div>
              <div className="text-xs font-black font-mono text-slate-200">{formatRp(entryPrice)}</div>
            </div>
            <div className="bg-emerald-500/5 p-2 rounded-xl border border-emerald-500/10">
              <div className="text-[8px] font-bold text-slate-500 uppercase">Target</div>
              <div className="text-xs font-black font-mono text-emerald-400">{formatRp(targetPrice)}</div>
            </div>
          </div>

          {/* Result */}
          {active && vMeta && (
            <div className="space-y-4">
              {/* Verdict Banner */}
              <div className={`flex items-center gap-3 p-4 rounded-xl border ${vMeta.bg} ${vMeta.border}`}>
                <VIcon size={20} className={vMeta.color} />
                <div className="flex-1">
                  <div className={`text-sm font-black ${vMeta.color}`}>{vMeta.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{active.advice}</div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] text-slate-500">Win Prob.</div>
                  <div className={`text-lg font-black font-mono ${vMeta.color}`}>{active.win_prob}%</div>
                </div>
              </div>

              {/* Key Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <StatBox
                  label="Rekomendasi Lot"
                  value={`${active.recommended_lots} lot`}
                  sub={`${active.shares.toLocaleString("id-ID")} lembar`}
                  color={active.recommended_lots > 0 ? "text-indigo-400" : "text-rose-400"}
                />
                <StatBox
                  label="Modal Digunakan"
                  value={formatRp(active.capital_used)}
                  sub={`${((active.capital_used / portfolio) * 100).toFixed(1)}% dari portfolio`}
                />
                <StatBox
                  label="Max. Kerugian (SL)"
                  value={formatRp(active.capital_at_risk)}
                  sub={`${active.risk_pct_of_port}% dari portfolio`}
                  color="text-rose-400"
                />
                <StatBox
                  label="Potensi Profit (TP)"
                  value={formatRp(active.potential_profit)}
                  sub={`+${active.reward_pct}% return`}
                  color="text-emerald-400"
                />
                <StatBox
                  label="Risk/Reward"
                  value={`1 : ${rrRatio}`}
                  sub={Number(rrRatio) >= 2 ? "✅ Excellent" : Number(rrRatio) >= 1.5 ? "✓ Good" : "⚠️ Low"}
                  color={Number(rrRatio) >= 2 ? "text-emerald-400" : Number(rrRatio) >= 1.5 ? "text-sky-400" : "text-amber-400"}
                />
                <StatBox
                  label="Expected Value"
                  value={formatRp(active.expected_value)}
                  sub={active.expected_value > 0 ? "Positive edge ✅" : "Negative edge ❌"}
                  color={active.expected_value > 0 ? "text-emerald-400" : "text-rose-400"}
                />
              </div>

              {/* Kelly detail */}
              {method === "kelly" && (
                <div className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04] text-[10px] text-slate-500 space-y-1 font-mono">
                  <div className="font-bold text-slate-400 text-[10px] uppercase tracking-wider mb-1">Kelly Formula Detail</div>
                  <div>Raw Kelly: <span className="text-slate-300">{active.kelly_fraction}%</span> of portfolio</div>
                  <div>Half-Kelly (dipakai): <span className="text-indigo-400">{active.half_kelly}%</span> — lebih aman untuk mengurangi variance</div>
                  <div>Win Prob (dari Confidence Score {confidenceScore}): <span className="text-slate-300">{active.win_prob}%</span></div>
                </div>
              )}

              {/* Fixed detail */}
              {method === "fixed" && (
                <div className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04] text-[10px] text-slate-500 space-y-1 font-mono">
                  <div className="font-bold text-slate-400 text-[10px] uppercase tracking-wider mb-1">Fixed % Risk Formula</div>
                  <div>Risk Budget: <span className="text-slate-300">{formatRp(portfolio * riskPct / 100)}</span> ({riskPct}% × modal)</div>
                  <div>Risk per Lembar: <span className="text-slate-300">{formatRp(entryPrice - stopLoss)}</span> (Entry − SL)</div>
                  <div>Lot = Risk Budget ÷ (Risk/Lembar × 100) = <span className="text-indigo-400">{active.recommended_lots} lot</span></div>
                </div>
              )}

              {/* Disclaimer */}
              <p className="text-[9px] text-slate-600 italic">
                ⚠️ Kalkulasi ini bersifat edukatif. Win probability estimasi berdasarkan confidence score AI, bukan jaminan. Selalu gunakan analisis pribadi dan manajemen risiko sendiri.
              </p>
            </div>
          )}

          {!active && (
            <div className="text-center py-6 text-slate-600 text-xs italic">
              Data harga tidak lengkap. Jalankan scanner untuk mendapatkan TP/SL dari ATR.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
