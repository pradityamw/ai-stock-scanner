"use client";

import React, { useState, useEffect } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { IDX_STOCK_UNIVERSE } from "@/lib/market_universe";
import { StockCard } from "@/components/stocks/StockCard";
import { SectorHeatmap } from "@/components/stocks/SectorHeatmap";
import { AgentProgress } from "@/components/stocks/AgentProgress";
import { ForeignFlowWidget } from "@/components/ForeignFlowWidget";
import { RefreshCw, TrendingUp, TrendingDown, Cpu, Server, Activity, Sparkles } from "lucide-react";

export default function DashboardPage() {
  const [scanStatus, setScanStatus] = useState({ is_running: false, progress: 0, message: "Idle" });

  const { data: opportunities, error: oppsError, mutate: mutateOpps } = useSWR(
    "scanner/results",
    () => api.getScanResults(),
    { refreshInterval: 10000 }
  );

  const { data: sectors, mutate: mutateSectors } = useSWR(
    "market/sectors",
    () => api.getSectorPerformance(),
    { refreshInterval: 60000 }
  );

  const { data: regime, mutate: mutateRegime } = useSWR(
    "market/regime",
    () => api.getMarketRegime(),
    { refreshInterval: 30000 }
  );

  useEffect(() => {
    const checkStatus = async () => {
      try {
        const status = await api.getScanStatus();
        setScanStatus(status);
      } catch (err) {
        console.error(err);
      }
    };
    checkStatus();
    const interval = setInterval(checkStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleRefresh = () => {
    mutateOpps();
    mutateSectors();
    mutateRegime();
  };

  const topOpportunities = opportunities ? opportunities.slice(0, 4) : [];

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-1 py-2">
      {/* Page Title */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/20 to-sky-500/10 border border-indigo-500/20 flex items-center justify-center">
              <Activity className="h-4 w-4 text-indigo-400" />
            </div>
            <h1 className="text-lg font-bold tracking-wide text-slate-100">
              Terminal Dashboard
            </h1>
          </div>
          <p className="text-xs text-slate-500 ml-10.5">Sistem riset pasar saham terintegrasi dengan kecerdasan buatan multi-agent.</p>
        </div>
        <button
          onClick={handleRefresh}
          className="p-2 bg-white/[0.02] hover:bg-white/[0.06] text-slate-400 border border-white/[0.04] rounded-xl transition-all active:scale-95 hover:text-slate-200"
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Market Regime */}
        <div className="premium-card p-5 flex flex-col justify-between h-44">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Market Regime</span>
            {regime?.status === "BULLISH" && (
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/15 flex items-center justify-center">
                <TrendingUp size={13} className="text-emerald-400" />
              </div>
            )}
            {regime?.status === "BEARISH" && (
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 border border-rose-500/15 flex items-center justify-center">
                <TrendingDown size={13} className="text-rose-400" />
              </div>
            )}
            {(!regime?.status || regime?.status === "SIDEWAYS") && (
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/15 flex items-center justify-center">
                <Activity size={13} className="text-amber-400" />
              </div>
            )}
          </div>
          <div>
            <div className={`text-2xl font-bold tracking-tight ${
              regime?.status === "BULLISH" ? "text-emerald-400" :
              regime?.status === "BEARISH" ? "text-rose-400" : "text-amber-400"
            }`}>
              {regime?.status ? `${regime.status} REGIME` : "LOADING..."}
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1.5">
              {regime ? `IHSG: ${regime.value} (${regime.change >= 0 ? "+" : ""}${regime.change}%)` : "Fetching indices..."}
            </div>
          </div>
          <div className="text-[11px] text-slate-500 border-t border-white/[0.04] pt-3 italic leading-relaxed">
            "{regime?.message || "Menganalisis pergerakan IHSG..."}"
          </div>
        </div>

        {/* Engine Status */}
        <div className="premium-card p-5 flex flex-col justify-between h-44">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Agent Network</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/15 flex items-center justify-center">
              <Cpu size={13} className="text-indigo-400" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-100 tracking-tight">
              ACTIVE NODES
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1.5">
              Gemini LLM Engine Online · 13 Agents Active
            </div>
          </div>
          <div className="border-t border-white/[0.04] pt-3 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">Scan Universe: {IDX_STOCK_UNIVERSE.length} Tickers</span>
            <span className="text-[11px] text-emerald-400 font-bold font-mono">13 Agents Active</span>
          </div>
        </div>

        {/* Database Status */}
        <div className="premium-card p-5 flex flex-col justify-between h-44">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Database & Cache</span>
            <div className="w-7 h-7 rounded-lg bg-slate-500/10 border border-white/[0.04] flex items-center justify-center">
              <Server size={13} className="text-slate-400" />
            </div>
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-100 tracking-tight">
              POSTGRES
            </div>
            <div className="text-[10px] text-slate-500 font-mono mt-1.5">
              Real-time Caching Active (5m TTL)
            </div>
          </div>
          <div className="border-t border-white/[0.04] pt-3 flex items-center justify-between">
            <span className="text-[11px] text-slate-500">Connection</span>
            <span className="text-[11px] text-emerald-400 font-bold font-mono">Supabase Connected</span>
          </div>
        </div>
      </div>

      {/* Scanner Live Progress */}
      {scanStatus.is_running && (
        <div className="w-full">
          <AgentProgress progress={scanStatus.progress} message={scanStatus.message} />
        </div>
      )}

      {/* Top Opportunities */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-white/[0.04] pb-3">
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
            Top Opportunity Signals
          </h2>
        </div>
        {topOpportunities.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {topOpportunities.map((stock) => (
              <StockCard key={stock.ticker} stock={stock} />
            ))}
          </div>
        ) : (
          <div className="premium-card p-10 text-center">
            <div className="w-10 h-10 rounded-2xl bg-white/[0.02] border border-white/[0.04] flex items-center justify-center mx-auto mb-3">
              <Activity className="h-5 w-5 text-slate-600" />
            </div>
            <p className="text-slate-500 text-xs font-mono">
              Belum ada data hasil pemindaian. Klik &ldquo;RUN AI SCAN&rdquo; di pojok kanan atas.
            </p>
          </div>
        )}
      </div>

      {/* Foreign Flow + Sector Performance side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Foreign Flow Widget */}
        <div className="lg:col-span-1">
          <ForeignFlowWidget />
        </div>

        {/* Sector Performance Heatmap */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.04] pb-3">
            <TrendingUp className="h-3.5 w-3.5 text-indigo-400" />
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
              Sector Performance Heatmap (1 Month)
            </h2>
          </div>
          {sectors ? (
            <SectorHeatmap sectors={sectors} />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-20 bg-white/[0.02] border border-white/[0.04] rounded-2xl animate-pulse" />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export const dynamic = "force-dynamic";
