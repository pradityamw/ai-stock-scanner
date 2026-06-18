"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";
import { isMarketOpen, formatChange } from "@/lib/utils";
import { Play, Loader2, Radio } from "lucide-react";
import useSWR from "swr";

export function MarketHeader() {
  const [currentTime, setCurrentTime] = useState("");
  const [scanProgress, setScanProgress] = useState<{ is_running: boolean; progress: number; message: string }>({
    is_running: false,
    progress: 0,
    message: "Idle"
  });

  // Fetch market breadth/IHSG status (refreshes every 30 seconds)
  const { data: breadth, mutate: mutateBreadth } = useSWR(
    "market/breadth",
    () => api.getMarketBreadth(),
    { refreshInterval: 30000 }
  );

  // Poll scan status while running
  useEffect(() => {
    let intervalId: any = null;

    const checkStatus = async () => {
      try {
        const status = await api.getScanStatus();
        setScanProgress(status);
        if (!status.is_running && intervalId) {
          clearInterval(intervalId);
          intervalId = null;
        }
      } catch (err) {
        console.error("Failed to check scan status", err);
      }
    };

    // Check status immediately
    checkStatus();

    // Setup polling
    intervalId = setInterval(checkStatus, 3000);

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [scanProgress.is_running]);

  // Live Clock in WIB (UTC+7)
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const wib = new Date(utc + 3600000 * 7);
      setCurrentTime(
        wib.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false
        }) + " WIB"
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleStartScan = async () => {
    if (scanProgress.is_running) return;
    try {
      setScanProgress({ is_running: true, progress: 0, message: "Triggering scanner..." });
      
      let weights = {};
      const saved = localStorage.getItem("scoring_weights");
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          // Convert percentages (e.g. 35) to decimals (e.g. 0.35)
          weights = {
            flow: (parsed.flow ?? 35) / 100,
            technical: (parsed.technical ?? 25) / 100,
            fundamental: (parsed.fundamental ?? 10) / 100,
            news: (parsed.news ?? 20) / 100,
            market: (parsed.market ?? 10) / 100
          };
        } catch (err) {
          console.error("Failed to parse weights from localStorage:", err);
        }
      }
      
      await api.runScan(weights);
    } catch (err) {
      console.error(err);
      alert("Failed to run scan. Make sure backend is running.");
    }
  };

  const ihsg = breadth?.ihsg;
  const isUp = (ihsg?.change_pct ?? 0) >= 0;

  return (
    <header className="h-16 glass-header px-6 flex items-center justify-between z-10 sticky top-0 shrink-0">
      {/* Market Ticker Stats */}
      <div className="flex items-center gap-6">
        {ihsg ? (
          <div className="flex items-center gap-2.5">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">IHSG (IDX)</span>
            <span className="font-mono text-xs font-bold text-slate-200">
              {ihsg.current.toLocaleString("id-ID")}
            </span>
            <span
              className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-md ${
                isUp ? "text-emerald-400 bg-emerald-500/10 border border-emerald-500/10" : "text-rose-400 bg-rose-500/10 border border-rose-500/10"
              }`}
            >
              {isUp ? "▲" : "▼"} {formatChange(ihsg.change_pct)}
            </span>
          </div>
        ) : (
          <div className="h-4 w-32 bg-white/[0.02] rounded-md animate-pulse" />
        )}

        {/* Market Status Pill */}
        <div className="flex items-center gap-2 bg-white/[0.02] border border-white/[0.04] px-2.5 py-1 rounded-full">
          <span className="relative flex h-1.5 w-1.5">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                breadth?.market_status === "OPEN"
                  ? "bg-emerald-400"
                  : breadth?.market_status === "PRE_MARKET"
                  ? "bg-amber-400"
                  : "bg-slate-500"
              }`}
            ></span>
            <span
              className={`relative inline-flex rounded-full h-1.5 w-1.5 ${
                breadth?.market_status === "OPEN"
                  ? "bg-emerald-500"
                  : breadth?.market_status === "PRE_MARKET"
                  ? "bg-amber-500"
                  : "bg-slate-500"
              }`}
            ></span>
          </span>
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
            {breadth?.market_status === "OPEN"
              ? "Market Open"
              : breadth?.market_status === "PRE_MARKET"
              ? "Pre-Market"
              : "Market Closed"}
          </span>
        </div>
      </div>

      {/* Live Time & Action Trigger */}
      <div className="flex items-center gap-4">
        {/* Scan Status Progress Bar */}
        {scanProgress.is_running && (
          <div className="flex items-center gap-3 bg-white/[0.02] border border-white/[0.04] px-3.5 py-1.5 rounded-xl text-xs">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            <span className="text-slate-300 font-medium font-mono text-[10px]">
              Scan: {scanProgress.progress}% - {scanProgress.message}
            </span>
            <div className="w-16 bg-white/[0.06] h-1 rounded-full overflow-hidden">
              <div
                className="bg-indigo-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${scanProgress.progress}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Clock */}
        <div className="text-[11px] font-mono font-medium text-slate-400 bg-white/[0.02] border border-white/[0.04] px-3 py-1.5 rounded-xl">
          {currentTime || "Loading..."}
        </div>

        {/* Scan Button */}
        <button
          onClick={handleStartScan}
          disabled={scanProgress.is_running}
          className={`flex items-center gap-2 px-4 py-1.5 rounded-xl text-[10px] font-bold tracking-wider uppercase transition-all ${
            scanProgress.is_running
              ? "bg-white/[0.02] text-slate-500 border border-white/[0.04] cursor-not-allowed"
              : "bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white shadow-lg shadow-indigo-500/10 active:scale-95"
          }`}
        >
          {scanProgress.is_running ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              SCANNING
            </>
          ) : (
            <>
              <Play className="h-3 w-3 fill-current" />
              RUN AI SCAN
            </>
          )}
        </button>
      </div>
    </header>
  );
}
export default MarketHeader;
