"use client";

import React from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { getScoreColor } from "@/lib/utils";
import Link from "next/link";
import { RefreshCw, Zap, PlayCircle } from "lucide-react";

export default function IntradayPage() {
  const { data: stocks, error, mutate, isValidating } = useSWR(
    "stocks/top/intraday",
    () => api.getTopIntraday(),
    { refreshInterval: 60000 }
  );

  const isEmpty = !isValidating && (!stocks || stocks.length === 0);
  const isLoading = isValidating && !stocks;
  const hasData = Array.isArray(stocks) && stocks.length > 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-4">
        <div>
          <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
            <Zap className="h-5 w-5 text-indigo-400" />
            Top Intraday Candidates
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Saham likuiditas tinggi dengan momentum volume spike &amp; flow score kuat — diperbarui setiap scan.
          </p>
        </div>
        <button
          onClick={() => mutate()}
          disabled={isValidating}
          className="p-2 bg-white/[0.02] hover:bg-white/[0.06] text-slate-400 border border-white/[0.04] rounded-xl transition-all active:scale-95 disabled:opacity-50"
        >
          <RefreshCw size={14} className={isValidating ? "animate-spin text-indigo-400" : ""} />
        </button>
      </div>

      {isLoading && (
        <div className="premium-card p-10 text-center">
          <RefreshCw className="h-8 w-8 text-indigo-400/50 mx-auto animate-spin" />
          <p className="text-slate-500 text-xs mt-3">Memuat data intraday...</p>
        </div>
      )}

      {isEmpty && (
        <div className="premium-card p-10 text-center space-y-4">
          <Zap className="h-10 w-10 text-indigo-400/40 mx-auto" />
          <p className="text-slate-300 font-semibold">Belum ada kandidat intraday hari ini</p>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            Kandidat intraday muncul setelah scanner menemukan saham dengan{" "}
            <span className="text-indigo-400 font-mono">Flow ≥ 65</span> dan{" "}
            <span className="text-indigo-400 font-mono">Technical ≥ 55</span>.
            Jalankan scanner dari Dashboard untuk memperbarui data.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 mt-2 px-4 py-2 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-300 rounded-xl text-xs font-semibold transition-all"
          >
            <PlayCircle size={14} />
            Pergi ke Dashboard &amp; Jalankan Scanner
          </Link>
        </div>
      )}

      {hasData && (
        <div className="premium-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.04] bg-white/[0.01] text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                  <th className="p-4">Ticker</th>
                  <th className="p-4">Company Name</th>
                  <th className="p-4">Sector</th>
                  <th className="p-4 text-right">Opp Score</th>
                  <th className="p-4 text-right">Confidence</th>
                  <th className="p-4 text-right">Flow Score</th>
                  <th className="p-4 text-right">Tech Score</th>
                  <th className="p-4 text-right">Risk Score</th>
                  <th className="p-4">AI Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-xs">
                {stocks!.map((stock) => {
                  const isLowRisk = stock.risk_score < 40;
                  return (
                    <tr
                      key={stock.ticker}
                      className="hover:bg-white/[0.02] transition-colors cursor-pointer"
                    >
                      <td className="p-4 font-mono font-bold text-indigo-400 tracking-wider">
                        <Link href={`/stocks/${stock.ticker.replace(".JK", "")}`}>
                          {stock.ticker.replace(".JK", "")}
                        </Link>
                      </td>
                      <td className="p-4 text-slate-300 font-medium">{stock.name}</td>
                      <td className="p-4 text-slate-400 font-medium">{stock.sector}</td>
                      <td className="p-4 text-right font-mono font-bold">
                        <span className={`px-2 py-0.5 rounded-md border ${getScoreColor(stock.opportunity_score)}`}>
                          {stock.opportunity_score.toFixed(1)}
                        </span>
                      </td>
                      <td className="p-4 text-right font-mono font-bold text-slate-300">
                        {stock.confidence_score.toFixed(1)}%
                      </td>
                      <td className="p-4 text-right font-mono text-indigo-400 font-bold">
                        {stock.flow_score.toFixed(1)}
                      </td>
                      <td className="p-4 text-right font-mono text-emerald-400 font-bold">
                        {stock.technical_score.toFixed(1)}
                      </td>
                      <td className={`p-4 text-right font-mono font-bold ${isLowRisk ? "text-emerald-400" : "text-rose-400"}`}>
                        {stock.risk_score.toFixed(1)}
                      </td>
                      <td className="p-4 text-slate-400 max-w-xs truncate italic">
                        &ldquo;{stock.ai_summary}&rdquo;
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
export const dynamic = "force-dynamic";
