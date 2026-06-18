"use client";

import React from "react";
import Link from "next/link";
import { formatChange, formatPrice, getClassificationBadgeColor } from "@/lib/utils";
import { ScoreGauge } from "./ScoreGauge";
import { TrendingUp, TrendingDown } from "lucide-react";

interface StockCardProps {
  stock: {
    ticker: string;
    name: string;
    sector: string;
    price?: number;
    opportunity_score: number;
    confidence_score?: number;
    classification: string;
    change_pct?: number;
    ai_summary?: string;
    technical_data?: {
      target_price?: number | null;
      stop_loss?: number | null;
    };
  };
}

export function StockCard({ stock }: StockCardProps) {
  const isUp = (stock.change_pct ?? 0) >= 0;

  // Accent glow based on score
  let hoverGlow = "";
  if (stock.opportunity_score >= 80) {
    hoverGlow = "hover:shadow-amber-500/5 hover:border-amber-500/20";
  } else if (stock.opportunity_score >= 60) {
    hoverGlow = "hover:shadow-indigo-500/5 hover:border-indigo-500/20";
  }

  return (
    <Link href={`/stocks/${stock.ticker.replace(".JK", "")}`}>
      <div className={`premium-card p-4 flex items-center justify-between cursor-pointer hover:translate-y-[-2px] ${hoverGlow}`}>
        {/* Left: Info & Price */}
        <div className="space-y-3 flex-1 min-w-0 pr-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-100 text-sm tracking-wider uppercase font-mono">
                {stock.ticker.replace(".JK", "")}
              </span>
              <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${getClassificationBadgeColor(stock.classification)}`}>
                {stock.classification}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 truncate font-medium mt-0.5">
              {stock.name}
            </div>
          </div>

          <div className="flex items-baseline gap-2.5">
            {stock.price ? (
              <span className="font-mono text-base font-bold text-slate-200 font-tabular">
                {formatPrice(stock.price)}
              </span>
            ) : (
              <span className="text-xs text-slate-600 font-mono">Price N/A</span>
            )}

            {stock.change_pct !== undefined && (
              <span className={`flex items-center text-xs font-bold font-mono ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                {isUp ? <TrendingUp size={11} className="mr-0.5" /> : <TrendingDown size={11} className="mr-0.5" />}
                {formatChange(stock.change_pct)}
              </span>
            )}
          </div>

          {stock.technical_data?.target_price && stock.technical_data?.stop_loss && (
            <div className="flex items-center gap-3 text-[10px] font-mono text-slate-400 mt-1">
              <span className="flex items-center gap-1">
                <span className="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">TP:</span>
                <span className="text-emerald-400 font-bold">{formatPrice(stock.technical_data.target_price)}</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="text-slate-500 font-semibold uppercase tracking-wider text-[9px]">SL:</span>
                <span className="text-rose-400 font-bold">{formatPrice(stock.technical_data.stop_loss)}</span>
              </span>
            </div>
          )}

          {stock.ai_summary && (
            <div className="text-[10px] text-slate-500 line-clamp-2 italic leading-relaxed border-l-2 border-indigo-500/20 pl-2 py-0.5">
              &ldquo;{stock.ai_summary}&rdquo;
            </div>
          )}
        </div>

        {/* Right: Score Gauge */}
        <div className="shrink-0">
          <ScoreGauge score={stock.opportunity_score} size="md" label="OPP" />
        </div>
      </div>
    </Link>
  );
}
export default StockCard;
