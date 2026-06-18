"use client";

import React from "react";
import { SectorData } from "@/lib/types";

interface SectorHeatmapProps {
  sectors: SectorData[];
}

export function SectorHeatmap({ sectors }: SectorHeatmapProps) {
  const getIntensityClass = (val: number) => {
    if (val >= 2.0) return "bg-emerald-950/60 border-emerald-500/30 text-emerald-400";
    if (val >= 0.5) return "bg-emerald-950/30 border-emerald-600/20 text-emerald-300";
    if (val > 0.0)  return "bg-emerald-950/15 border-emerald-700/15 text-emerald-200";
    if (val <= -2.0) return "bg-rose-950/60 border-rose-500/30 text-rose-400";
    if (val <= -0.5) return "bg-rose-950/30 border-rose-600/20 text-rose-300";
    if (val < 0.0)  return "bg-rose-950/15 border-rose-700/15 text-rose-200";
    return "bg-white/[0.02] border-white/[0.04] text-slate-400";
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
      {sectors.map((sec) => {
        const isPositive = sec.return_1m_pct >= 0;
        return (
          <div
            key={sec.sector}
            className={`p-3.5 border rounded-2xl transition-all duration-300 hover:scale-[1.02] flex flex-col justify-between h-[4.5rem] ${getIntensityClass(
              sec.return_1m_pct
            )}`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider truncate opacity-80">
              {sec.sector}
            </div>
            <div className="flex items-baseline justify-between mt-2">
              <span className="text-[9px] text-slate-500 font-semibold">
                {sec.stocks_count} Tickers
              </span>
              <span className="font-mono text-sm font-black">
                {isPositive ? "+" : ""}
                {sec.return_1m_pct.toFixed(2)}%
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
export default SectorHeatmap;
