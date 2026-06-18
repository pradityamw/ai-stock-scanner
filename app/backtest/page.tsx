"use client";

import React from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { formatPrice } from "@/lib/utils";
import Link from "next/link";
import {
  RefreshCw,
  TrendingUp,
  Activity,
  Zap,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  PlayCircle,
  AlertCircle
} from "lucide-react";

export default function BacktestPage() {
  const { data: backtest, error, mutate, isValidating } = useSWR(
    "scanner/backtest",
    () => api.getBacktestResults(),
    { refreshInterval: 0, revalidateOnFocus: false } // Trigger manually or on first load
  );

  const isLoading = isValidating && !backtest;
  const hasData = backtest && backtest.stats;

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-1 py-2">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-4">
        <div>
          <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-indigo-400" />
            Historical Backtesting Dashboard
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Mengukur akurasi dan kinerja sinyal scanner AI pada data historis 30 hari terakhir.
          </p>
        </div>
        <button
          onClick={() => mutate()}
          disabled={isValidating}
          className="p-2 bg-white/[0.02] hover:bg-white/[0.06] text-slate-400 border border-white/[0.04] rounded-xl transition-all active:scale-95 disabled:opacity-50 flex items-center gap-1.5 text-xs font-semibold"
        >
          <RefreshCw size={14} className={isValidating ? "animate-spin text-indigo-400" : ""} />
          {isValidating ? "Running Backtest..." : "Recalculate Backtest"}
        </button>
      </div>

      {isLoading && (
        <div className="premium-card p-14 text-center">
          <RefreshCw className="h-8 w-8 text-indigo-400/50 mx-auto animate-spin" />
          <p className="text-slate-300 font-semibold mt-4 text-sm">Menjalankan Pengujian Historis...</p>
          <p className="text-slate-500 text-xs mt-2 max-w-md mx-auto">
            Sistem sedang menguji sinyal pada rentang data 30 hari ke belakang dan mencocokkan target take-profit serta stop-loss. Proses ini memakan waktu ~10 detik.
          </p>
        </div>
      )}

      {error && (
        <div className="premium-card p-10 text-center space-y-3">
          <AlertCircle className="h-8 w-8 text-rose-500/80 mx-auto" />
          <p className="text-slate-200 font-bold text-sm">Gagal memuat hasil backtesting</p>
          <p className="text-slate-500 text-xs">{error.message || "Pastikan backend server aktif."}</p>
        </div>
      )}

      {hasData && (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Total Signals */}
            <div className="premium-card p-5 flex flex-col justify-between h-32">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Total Sinyal Dievaluasi</span>
              <div className="text-3xl font-black text-slate-100 font-mono">
                {backtest.stats.totalSignals}
              </div>
              <span className="text-[10px] text-slate-500">Sampel rekomendasi di IDX dalam 30 hari terakhir</span>
            </div>

            {/* Overall Win Rate */}
            <div className="premium-card p-5 flex flex-col justify-between h-32">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Rata-rata Win Rate</span>
              <div className="text-3xl font-black text-emerald-400 font-mono">
                {backtest.stats.winRate}%
              </div>
              <span className="text-[10px] text-slate-500">Sinyal yang berhasil mencapai Target Profit sebelum Stop Loss</span>
            </div>

            {/* Average Return */}
            <div className="premium-card p-5 flex flex-col justify-between h-32">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">Rata-rata Return Sinyal</span>
              <div className={`text-3xl font-black font-mono ${backtest.stats.avgReturn >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                {backtest.stats.avgReturn >= 0 ? "+" : ""}{backtest.stats.avgReturn}%
              </div>
              <span className="text-[10px] text-slate-500">Performa akhir kumulatif setelah evaluasi hold period</span>
            </div>
          </div>

          {/* Classification Specific Win-rates */}
          <div className="space-y-4">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Statistik Berdasarkan Klasifikasi</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Intraday */}
              <div className="premium-card p-5 space-y-3">
                <div className="flex justify-between items-center border-b border-white/[0.04] pb-2">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Zap className="h-3.5 w-3.5 text-indigo-400" /> Intraday Sinyal
                  </span>
                  <span className="text-[9px] text-slate-500 font-mono font-bold">{backtest.stats.classifications.INTRADAY.count} Tickers</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Win Rate:</span>
                  <span className="text-lg font-black text-emerald-400 font-mono">{backtest.stats.classifications.INTRADAY.winRate}%</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Avg Return:</span>
                  <span className="text-xs font-bold text-slate-300 font-mono">
                    {backtest.stats.classifications.INTRADAY.avgReturn}%
                  </span>
                </div>
                <div className="text-[9px] text-slate-500 italic pt-1 leading-normal">
                  Target Profit: +2.0% · Stop Loss: -2.0% · Hold: 1 Hari
                </div>
              </div>

              {/* Swing */}
              <div className="premium-card p-5 space-y-3">
                <div className="flex justify-between items-center border-b border-white/[0.04] pb-2">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5 text-emerald-400" /> Swing Sinyal
                  </span>
                  <span className="text-[9px] text-slate-500 font-mono font-bold">{backtest.stats.classifications.SWING.count} Tickers</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Win Rate:</span>
                  <span className="text-lg font-black text-emerald-400 font-mono">{backtest.stats.classifications.SWING.winRate}%</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Avg Return:</span>
                  <span className="text-xs font-bold text-slate-300 font-mono">
                    {backtest.stats.classifications.SWING.avgReturn}%
                  </span>
                </div>
                <div className="text-[9px] text-slate-500 italic pt-1 leading-normal">
                  Target Profit: +5.0% · Stop Loss: -3.5% · Hold: 5 Hari
                </div>
              </div>

              {/* Longterm */}
              <div className="premium-card p-5 space-y-3">
                <div className="flex justify-between items-center border-b border-white/[0.04] pb-2">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-sky-400" /> Longterm Sinyal
                  </span>
                  <span className="text-[9px] text-slate-500 font-mono font-bold">{backtest.stats.classifications.LONGTERM.count} Tickers</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Win Rate:</span>
                  <span className="text-lg font-black text-emerald-400 font-mono">{backtest.stats.classifications.LONGTERM.winRate}%</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-[10px] text-slate-400 font-medium">Avg Return:</span>
                  <span className="text-xs font-bold text-slate-300 font-mono">
                    {backtest.stats.classifications.LONGTERM.avgReturn}%
                  </span>
                </div>
                <div className="text-[9px] text-slate-500 italic pt-1 leading-normal">
                  Target Profit: +10.0% · Stop Loss: -6.0% · Hold: 10 Hari
                </div>
              </div>
            </div>
          </div>

          {/* Historical Trades Log */}
          <div className="space-y-4">
            <h2 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Log Pengujian Transaksi Historis</h2>
            <div className="premium-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.04] bg-white/[0.01] text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                      <th className="p-4">Tanggal</th>
                      <th className="p-4">Ticker</th>
                      <th className="p-4">Nama Saham</th>
                      <th className="p-4">Klasifikasi</th>
                      <th className="p-4 text-right">Opp Score</th>
                      <th className="p-4 text-right">Max Return</th>
                      <th className="p-4 text-right">Final Return</th>
                      <th className="p-4 text-center">Hasil</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-xs">
                    {backtest.trades.map((t: any, i: number) => (
                      <tr key={i} className="hover:bg-white/[0.01] transition-colors">
                        <td className="p-4 font-mono text-slate-400">{t.date}</td>
                        <td className="p-4 font-mono font-bold text-indigo-400">
                          <Link href={`/stocks/${t.ticker}`}>
                            {t.ticker}
                          </Link>
                        </td>
                        <td className="p-4 text-slate-300 font-medium">{t.name}</td>
                        <td className="p-4">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            t.classification === "INTRADAY" ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400" :
                            t.classification === "SWING" ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                            "bg-sky-500/10 border-sky-500/20 text-sky-400"
                          }`}>
                            {t.classification}
                          </span>
                        </td>
                        <td className="p-4 text-right font-mono text-slate-300 font-bold">{t.score.toFixed(1)}</td>
                        <td className="p-4 text-right font-mono text-emerald-400 font-bold">+{t.maxReturn}%</td>
                        <td className={`p-4 text-right font-mono font-bold ${t.finalReturn >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {t.finalReturn >= 0 ? "+" : ""}{t.finalReturn}%
                        </td>
                        <td className="p-4 flex items-center justify-center">
                          {t.success ? (
                            <div className="flex items-center gap-1 text-emerald-400 font-bold text-[10px] bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                              <CheckCircle2 size={10} /> TARGET HIT
                            </div>
                          ) : (
                            <div className="flex items-center gap-1 text-rose-400 font-bold text-[10px] bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-md">
                              <XCircle size={10} /> STOP LOSS/EXIT
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* If no data yet on load */}
      {!backtest && !isLoading && !error && (
        <div className="premium-card p-12 text-center space-y-4">
          <TrendingUp className="h-10 w-10 text-indigo-400/40 mx-auto animate-pulse" />
          <p className="text-slate-300 font-semibold">Belum ada data pengujian backtest</p>
          <p className="text-slate-500 text-xs max-w-sm mx-auto">
            Klik tombol di bawah untuk menjalankan mesin pengujian dan mengevaluasi kinerja sinyal berdasarkan data pasar historis.
          </p>
          <button
            onClick={() => mutate()}
            className="inline-flex items-center gap-2 mt-2 px-4 py-2 bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/30 text-indigo-300 rounded-xl text-xs font-semibold transition-all active:scale-95"
          >
            <PlayCircle size={14} />
            Jalankan Backtesting 30 Hari
          </button>
        </div>
      )}
    </div>
  );
}
