"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  RefreshCw,
  BarChart3,
  Loader2,
  AlertCircle,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
  CircleDot,
  Info,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface SectorData {
  sector:         string;
  label:          string;
  emoji:          string;
  color:          string;
  return_1w:      number;
  return_1m:      number;
  return_3m:      number;
  rs_vs_ihsg_1m:  number;
  rs_vs_ihsg_3m:  number;
  momentum_score: number;
  trend:          "BULLISH" | "NEUTRAL" | "BEARISH";
  ema_signal:     "ABOVE" | "BELOW";
  rotation_phase: "LEADING" | "IMPROVING" | "LAGGING" | "WEAKENING";
  top_stocks:     string[];
}

interface SectorResult {
  sectors:          SectorData[];
  ihsg_return_1m:   number;
  ihsg_return_3m:   number;
  cycle_phase:      string;
  leading_sectors:  string[];
  lagging_sectors:  string[];
  top_sector:       string;
  worst_sector:     string;
  fetched_at:       string;
}

type SortKey = "momentum_score" | "return_1m" | "return_3m" | "rs_vs_ihsg_1m";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const PHASE_META: Record<string, { color: string; bg: string; border: string; desc: string }> = {
  LEADING:   { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", desc: "Strong momentum, outperforming IHSG" },
  IMPROVING: { color: "text-sky-400",     bg: "bg-sky-500/10",     border: "border-sky-500/30",     desc: "Gaining momentum, turning bullish" },
  WEAKENING: { color: "text-amber-400",   bg: "bg-amber-500/10",   border: "border-amber-500/30",   desc: "Momentum fading, watch closely" },
  LAGGING:   { color: "text-rose-400",    bg: "bg-rose-500/10",    border: "border-rose-500/30",    desc: "Underperforming, avoid or wait" },
};

const TREND_ICON = {
  BULLISH: TrendingUp,
  NEUTRAL: Minus,
  BEARISH: TrendingDown,
};

const TREND_COLOR = {
  BULLISH: "text-emerald-400",
  NEUTRAL: "text-slate-400",
  BEARISH: "text-rose-400",
};

function pct(val: number, showPlus = true) {
  const sign = val > 0 ? (showPlus ? "+" : "") : "";
  return `${sign}${val.toFixed(2)}%`;
}

function ReturnBadge({ value }: { value: number }) {
  const color = value > 0 ? "text-emerald-400" : value < 0 ? "text-rose-400" : "text-slate-400";
  const Icon  = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  return (
    <span className={`flex items-center gap-0.5 font-mono font-bold text-xs ${color}`}>
      <Icon size={11} />
      {pct(value)}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Rotation Quadrant Chart (RRG-style scatter)
// ─────────────────────────────────────────────────────────────────────────────
function RotationQuadrant({ sectors }: { sectors: SectorData[] }) {
  // X axis = RS vs IHSG 3M, Y axis = RS vs IHSG 1M
  const maxAbs = Math.max(
    ...sectors.flatMap((s) => [Math.abs(s.rs_vs_ihsg_1m), Math.abs(s.rs_vs_ihsg_3m)]),
    1
  );

  const toPercent = (val: number) => ((val / maxAbs) * 40 + 50); // 10–90%

  const QUADRANT_LABELS = [
    { x: 75, y: 25, label: "LEADING",   color: "text-emerald-500/40" },
    { x: 25, y: 25, label: "IMPROVING", color: "text-sky-500/40"     },
    { x: 25, y: 75, label: "LAGGING",   color: "text-rose-500/40"    },
    { x: 75, y: 75, label: "WEAKENING", color: "text-amber-500/40"   },
  ];

  return (
    <div className="glass-card rounded-2xl border border-white/[0.06] p-5 space-y-3">
      <div className="flex items-center gap-2">
        <BarChart3 size={14} className="text-indigo-400" />
        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-300">Relative Rotation Graph (RRG)</h3>
      </div>
      <p className="text-[10px] text-slate-500">X = RS vs IHSG 3M · Y = RS vs IHSG 1M</p>

      <div className="relative w-full aspect-square max-w-sm mx-auto">
        {/* Quadrant background */}
        <div className="absolute inset-0 rounded-xl overflow-hidden">
          <div className="absolute left-0 top-0 w-1/2 h-1/2 bg-sky-500/5 border-r border-b border-white/[0.04]" />
          <div className="absolute right-0 top-0 w-1/2 h-1/2 bg-emerald-500/5 border-b border-white/[0.04]" />
          <div className="absolute left-0 bottom-0 w-1/2 h-1/2 bg-rose-500/5 border-r border-white/[0.04]" />
          <div className="absolute right-0 bottom-0 w-1/2 h-1/2 bg-amber-500/5" />
        </div>

        {/* Axes */}
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/[0.08]" />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-white/[0.08]" />

        {/* Quadrant labels */}
        {QUADRANT_LABELS.map((q) => (
          <div
            key={q.label}
            className={`absolute text-[9px] font-black uppercase tracking-widest ${q.color}`}
            style={{ left: `${q.x}%`, top: `${q.y}%`, transform: "translate(-50%,-50%)" }}
          >
            {q.label}
          </div>
        ))}

        {/* Sector dots */}
        {sectors.map((s) => {
          const cx = toPercent(s.rs_vs_ihsg_3m);
          const cy = 100 - toPercent(s.rs_vs_ihsg_1m); // invert Y
          return (
            <div
              key={s.sector}
              className="absolute group"
              style={{ left: `${cx}%`, top: `${cy}%`, transform: "translate(-50%,-50%)" }}
            >
              {/* Dot */}
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-sm cursor-default transition-transform group-hover:scale-125 shadow-lg"
                style={{ backgroundColor: s.color + "30", border: `1.5px solid ${s.color}80` }}
                title={`${s.sector} | RS 1M: ${pct(s.rs_vs_ihsg_1m)} | RS 3M: ${pct(s.rs_vs_ihsg_3m)}`}
              >
                <span className="text-sm leading-none">{s.emoji}</span>
              </div>
              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-[9px] whitespace-nowrap z-50 shadow-xl pointer-events-none">
                <div className="font-bold text-slate-200">{s.emoji} {s.sector}</div>
                <div className="text-slate-400">RS 1M: <span className={s.rs_vs_ihsg_1m >= 0 ? "text-emerald-400" : "text-rose-400"}>{pct(s.rs_vs_ihsg_1m)}</span></div>
                <div className="text-slate-400">RS 3M: <span className={s.rs_vs_ihsg_3m >= 0 ? "text-emerald-400" : "text-rose-400"}>{pct(s.rs_vs_ihsg_3m)}</span></div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Axis labels */}
      <div className="flex justify-between text-[9px] text-slate-600 font-mono">
        <span>← 3M RS Underperform</span>
        <span>3M RS Outperform →</span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sector Card
// ─────────────────────────────────────────────────────────────────────────────
function SectorCard({ sector, rank, ihsgReturn1m }: { sector: SectorData; rank: number; ihsgReturn1m: number }) {
  const phase = PHASE_META[sector.rotation_phase];
  const TrendIcon = TREND_ICON[sector.trend];

  return (
    <div className="glass-card rounded-2xl border border-white/[0.05] p-4 hover:border-white/[0.1] transition-all duration-200 hover:scale-[1.01] group space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
            style={{ backgroundColor: sector.color + "20", border: `1px solid ${sector.color}40` }}
          >
            {sector.emoji}
          </div>
          <div>
            <div className="text-xs font-bold text-slate-200">{sector.sector}</div>
            <div className="text-[9px] text-slate-500">{sector.label}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[9px] text-slate-600 font-mono">#{rank}</div>
          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${phase.bg} ${phase.color} ${phase.border}`}>
            {sector.rotation_phase}
          </span>
        </div>
      </div>

      {/* Returns row */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: "1W",  val: sector.return_1w  },
          { label: "1M",  val: sector.return_1m  },
          { label: "3M",  val: sector.return_3m  },
        ].map((r) => (
          <div key={r.label} className="bg-white/[0.02] rounded-lg p-1.5">
            <div className="text-[8px] text-slate-600 font-bold uppercase">{r.label}</div>
            <ReturnBadge value={r.val} />
          </div>
        ))}
      </div>

      {/* RS vs IHSG */}
      <div className="flex items-center justify-between">
        <div className="text-[9px] text-slate-500">RS vs IHSG (1M)</div>
        <ReturnBadge value={sector.rs_vs_ihsg_1m} />
      </div>

      {/* Momentum bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-[9px]">
          <span className="text-slate-500">Momentum</span>
          <span className="font-bold text-slate-300">{sector.momentum_score}</span>
        </div>
        <div className="w-full bg-white/[0.04] rounded-full h-1.5">
          <div
            className="h-1.5 rounded-full transition-all duration-700"
            style={{
              width: `${sector.momentum_score}%`,
              backgroundColor: sector.color
            }}
          />
        </div>
      </div>

      {/* Trend + EMA signal */}
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-1 text-[9px] font-bold ${TREND_COLOR[sector.trend]}`}>
          <TrendIcon size={10} />
          {sector.trend}
        </div>
        <div className={`text-[9px] font-bold ${sector.ema_signal === "ABOVE" ? "text-emerald-400" : "text-rose-400"}`}>
          {sector.ema_signal === "ABOVE" ? "↑ Above EMA20" : "↓ Below EMA20"}
        </div>
      </div>

      {/* Top stocks */}
      <div className="flex items-center gap-1 flex-wrap">
        <span className="text-[8px] text-slate-600">Top:</span>
        {sector.top_stocks.map((s) => (
          <span key={s} className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/[0.03] border border-white/[0.05] text-slate-400">
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Cycle Phase Badge
// ─────────────────────────────────────────────────────────────────────────────
function CyclePhaseBadge({ phase }: { phase: string }) {
  const cycleColors: Record<string, string> = {
    "Early Recovery": "text-sky-400 bg-sky-500/10 border-sky-500/30",
    "Mid Expansion":  "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
    "Late Expansion": "text-amber-400 bg-amber-500/10 border-amber-500/30",
    "Contraction":    "text-rose-400 bg-rose-500/10 border-rose-500/30",
    "Transition":     "text-slate-400 bg-white/[0.04] border-white/[0.08]",
  };
  const cls = cycleColors[phase] ?? cycleColors["Transition"];
  return (
    <span className={`text-xs font-bold px-3 py-1 rounded-full border ${cls}`}>
      {phase}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────────────────────
export default function SectorsPage() {
  const [data, setData]       = useState<SectorResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);
  const [sort, setSort]       = useState<SortKey>("momentum_score");

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch("/api/sectors");
      const json = await res.json();
      if (json.success) setData(json);
      else setError(json.error ?? "Failed to load");
    } catch (e: any) {
      setError(e.message ?? "Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const sorted = useMemo(() => {
    if (!data) return [];
    return [...data.sectors].sort((a, b) => b[sort] - a[sort]);
  }, [data, sort]);

  const SORT_OPTIONS: { key: SortKey; label: string }[] = [
    { key: "momentum_score",  label: "Momentum"   },
    { key: "return_1m",       label: "Return 1M"  },
    { key: "return_3m",       label: "Return 3M"  },
    { key: "rs_vs_ihsg_1m",   label: "RS vs IHSG" },
  ];

  return (
    <div className="space-y-6">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400 tracking-tight">
            Sector Rotation Engine
          </h1>
          <p className="text-slate-500 text-xs mt-1">
            Analisis rotasi sektor IDX real-time — Relative Strength, Momentum &amp; Cycle Phase
          </p>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs font-semibold hover:bg-indigo-500/20 transition-all"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Refresh Data
        </button>
      </div>

      {/* ── Loading / Error ──────────────────────────────────────────────── */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-28 gap-4 text-slate-500">
          <Loader2 size={40} className="animate-spin text-indigo-400" />
          <p className="text-sm">Menganalisis 9 sektor IDX dari Yahoo Finance…</p>
          <p className="text-xs text-slate-600">Proses ini membutuhkan 20–40 detik</p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* ── Content ─────────────────────────────────────────────────────── */}
      {data && !loading && (
        <>
          {/* ── Summary Bar ─────────────────────────────────────────────── */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-card rounded-xl p-4 border border-white/[0.05] bg-indigo-500/5">
              <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">Cycle Phase</div>
              <CyclePhaseBadge phase={data.cycle_phase} />
            </div>
            <div className="glass-card rounded-xl p-4 border border-white/[0.05]">
              <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">IHSG Return 1M</div>
              <ReturnBadge value={data.ihsg_return_1m} />
            </div>
            <div className="glass-card rounded-xl p-4 border border-emerald-500/20 bg-emerald-500/5">
              <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">🏆 Top Sektor</div>
              <div className="text-xs font-bold text-emerald-400">{data.top_sector}</div>
            </div>
            <div className="glass-card rounded-xl p-4 border border-rose-500/20 bg-rose-500/5">
              <div className="text-[10px] text-slate-500 font-semibold uppercase mb-1">⚠️ Worst Sektor</div>
              <div className="text-xs font-bold text-rose-400">{data.worst_sector}</div>
            </div>
          </div>

          {/* ── Cycle Explanation ────────────────────────────────────────── */}
          <div className="glass-card rounded-xl p-4 border border-white/[0.05] flex items-start gap-3">
            <Info size={14} className="text-indigo-400 shrink-0 mt-0.5" />
            <div className="text-[11px] text-slate-400 leading-relaxed">
              <span className="font-bold text-slate-200">Siklus Terdeteksi: </span>
              <CyclePhaseBadge phase={data.cycle_phase} />
              {" "}— Pada fase ini, sektor yang biasanya outperform adalah{" "}
              <span className="text-indigo-300 font-semibold">
                {data.leading_sectors.slice(0, 3).join(", ") || "belum terdeteksi"}
              </span>.
              Sektor yang sebaiknya dihindari:{" "}
              <span className="text-rose-400 font-semibold">
                {data.lagging_sectors.slice(0, 3).join(", ") || "tidak ada"}
              </span>.
            </div>
          </div>

          {/* ── Main Layout: Grid + RRG ──────────────────────────────────── */}
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6">
            {/* ── Sector Cards Grid ───────────────────────────────────────── */}
            <div className="space-y-4">
              {/* Sort pills */}
              <div className="flex items-center gap-2 flex-wrap">
                <Zap size={11} className="text-slate-500" />
                <span className="text-[10px] text-slate-500 font-semibold uppercase">Sort by:</span>
                {SORT_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setSort(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-[10px] font-semibold border transition-all ${
                      sort === opt.key
                        ? "text-indigo-400 bg-indigo-500/10 border-indigo-500/20"
                        : "text-slate-500 border-white/[0.04] hover:border-white/[0.08] hover:text-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sorted.map((s, i) => (
                  <SectorCard
                    key={s.sector}
                    sector={s}
                    rank={i + 1}
                    ihsgReturn1m={data.ihsg_return_1m}
                  />
                ))}
              </div>
            </div>

            {/* ── Right: RRG + Phase Legend ───────────────────────────────── */}
            <div className="space-y-4">
              <RotationQuadrant sectors={data.sectors} />

              {/* Rotation Phase Legend */}
              <div className="glass-card rounded-2xl border border-white/[0.06] p-4 space-y-3">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Phase Legenda</h3>
                {Object.entries(PHASE_META).map(([phase, meta]) => (
                  <div key={phase} className={`p-2.5 rounded-lg ${meta.bg} border ${meta.border} space-y-0.5`}>
                    <div className={`text-[10px] font-black ${meta.color}`}>{phase}</div>
                    <div className="text-[9px] text-slate-500">{meta.desc}</div>
                  </div>
                ))}
              </div>

              {/* Data freshness */}
              {data.fetched_at && (
                <div className="text-[9px] text-slate-600 text-center font-mono">
                  Data: {new Date(data.fetched_at).toLocaleString("id-ID")}
                </div>
              )}
            </div>
          </div>

          {/* ── Heatmap Table ─────────────────────────────────────────────── */}
          <div className="glass-card rounded-2xl border border-white/[0.06] overflow-hidden">
            <div className="px-5 py-3 border-b border-white/[0.04] flex items-center gap-2">
              <BarChart3 size={13} className="text-indigo-400" />
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Sector Heatmap Table</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/[0.04] text-[9px] text-slate-500 uppercase font-bold">
                    <th className="px-4 py-3 text-left">Sector</th>
                    <th className="px-4 py-3 text-right">1W</th>
                    <th className="px-4 py-3 text-right">1M</th>
                    <th className="px-4 py-3 text-right">3M</th>
                    <th className="px-4 py-3 text-right">RS 1M</th>
                    <th className="px-4 py-3 text-right">RS 3M</th>
                    <th className="px-4 py-3 text-center">Momentum</th>
                    <th className="px-4 py-3 text-center">Phase</th>
                    <th className="px-4 py-3 text-center">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.02]">
                  {sorted.map((s) => {
                    const phase = PHASE_META[s.rotation_phase];
                    const TIcon = TREND_ICON[s.trend];
                    return (
                      <tr key={s.sector} className="hover:bg-white/[0.015] transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span>{s.emoji}</span>
                            <div>
                              <div className="font-bold text-slate-200">{s.sector}</div>
                              <div className="text-[9px] text-slate-600">{s.label}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right"><ReturnBadge value={s.return_1w} /></td>
                        <td className="px-4 py-3 text-right"><ReturnBadge value={s.return_1m} /></td>
                        <td className="px-4 py-3 text-right"><ReturnBadge value={s.return_3m} /></td>
                        <td className="px-4 py-3 text-right"><ReturnBadge value={s.rs_vs_ihsg_1m} /></td>
                        <td className="px-4 py-3 text-right"><ReturnBadge value={s.rs_vs_ihsg_3m} /></td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-white/[0.04] rounded-full h-1.5">
                              <div
                                className="h-1.5 rounded-full"
                                style={{ width: `${s.momentum_score}%`, backgroundColor: s.color }}
                              />
                            </div>
                            <span className="font-mono text-slate-400 text-[10px] w-6 text-right">{s.momentum_score}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${phase.bg} ${phase.color} ${phase.border}`}>
                            {s.rotation_phase}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <TIcon size={13} className={TREND_COLOR[s.trend]} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
