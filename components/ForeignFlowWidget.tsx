"use client";

import React from "react";
import useSWR from "swr";
import { TrendingUp, TrendingDown, Globe, RefreshCw, AlertCircle } from "lucide-react";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

function formatIDR(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000_000) return `${(val / 1_000_000_000_000).toFixed(1)}T`;
  if (abs >= 1_000_000_000)     return `${(val / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000)         return `${(val / 1_000_000).toFixed(1)}M`;
  return val.toLocaleString("id-ID");
}

export function ForeignFlowWidget() {
  const { data, isLoading, error } = useSWR(
    "/api/market/foreign-flow",
    fetcher,
    { refreshInterval: 5 * 60 * 1000 } // refresh every 5 min
  );

  const topBuyers  = data?.top_buyers  || [];
  const topSellers = data?.top_sellers || [];
  const totalNet   = data?.total_net   ?? 0;
  const date       = data?.date        || "";
  const hasData    = topBuyers.length > 0 || topSellers.length > 0;

  return (
    <div className="premium-card p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-3">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-sky-400" />
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Foreign Flow IDX
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {isLoading && <RefreshCw size={11} className="animate-spin text-slate-600" />}
          {date && (
            <span className="text-[10px] text-slate-600 font-mono">{date}</span>
          )}
        </div>
      </div>

      {/* Total Net */}
      <div className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
        totalNet > 0
          ? "bg-emerald-500/5 border-emerald-500/15"
          : totalNet < 0
          ? "bg-rose-500/5 border-rose-500/15"
          : "bg-white/[0.02] border-white/[0.04]"
      }`}>
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Total Net Asing</span>
        <span className={`font-mono font-bold text-sm ${
          totalNet > 0 ? "text-emerald-400" : totalNet < 0 ? "text-rose-400" : "text-slate-400"
        }`}>
          {totalNet > 0 ? "+" : ""}{formatIDR(totalNet)}
        </span>
      </div>

      {!hasData && !isLoading && (
        <div className="py-4 text-center">
          <AlertCircle className="h-5 w-5 text-slate-600 mx-auto mb-2" />
          <p className="text-slate-600 text-[11px] font-mono">
            {error ? "Gagal ambil data IDX." : "Data belum tersedia untuk hari ini."}
          </p>
          <p className="text-slate-700 text-[10px] mt-1">Data diambil otomatis dari IDX setiap hari trading.</p>
        </div>
      )}

      {hasData && (
        <div className="grid grid-cols-2 gap-4">
          {/* Top Foreign Buyers */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 mb-2">
              <TrendingUp size={11} className="text-emerald-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest text-emerald-500">Top Buyer</span>
            </div>
            {topBuyers.slice(0, 6).map((entry: any) => (
              <div key={entry.ticker} className="flex items-center justify-between">
                <span className="font-mono font-bold text-[10px] text-indigo-400">
                  {entry.ticker}
                </span>
                <span className="font-mono text-[10px] text-emerald-400 font-bold">
                  +{formatIDR(entry.foreign_net)}
                </span>
              </div>
            ))}
          </div>

          {/* Top Foreign Sellers */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 mb-2">
              <TrendingDown size={11} className="text-rose-400" />
              <span className="text-[9px] font-bold uppercase tracking-widest text-rose-500">Top Seller</span>
            </div>
            {topSellers.slice(0, 6).map((entry: any) => (
              <div key={entry.ticker} className="flex items-center justify-between">
                <span className="font-mono font-bold text-[10px] text-indigo-400">
                  {entry.ticker}
                </span>
                <span className="font-mono text-[10px] text-rose-400 font-bold">
                  {formatIDR(entry.foreign_net)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Source note */}
      <p className="text-[9px] text-slate-700 font-mono text-right">
        Sumber: IDX.co.id · Auto-refresh 5 menit
      </p>
    </div>
  );
}
