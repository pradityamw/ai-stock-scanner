"use client";

import React from "react";
import useSWR from "swr";
import { BarChart2, TrendingUp, Target, AlertCircle, CheckCircle, XCircle, Clock } from "lucide-react";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

function WinRateBadge({ rate }: { rate: number | null }) {
  if (rate === null) return <span className="text-slate-600 font-mono text-xs">N/A</span>;
  const color = rate >= 65 ? "text-emerald-400" : rate >= 50 ? "text-yellow-400" : "text-rose-400";
  return <span className={`font-mono font-bold text-sm ${color}`}>{rate.toFixed(1)}%</span>;
}

function ReturnBadge({ ret }: { ret: number | null }) {
  if (ret === null) return <span className="text-slate-600 font-mono text-xs">N/A</span>;
  const color = ret > 0 ? "text-emerald-400" : ret < 0 ? "text-rose-400" : "text-slate-400";
  return <span className={`font-mono font-bold text-xs ${color}`}>{ret > 0 ? "+" : ""}{ret.toFixed(2)}%</span>;
}

const CLASS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: string; desc: string }> = {
  INTRADAY: { label: "Intraday", color: "text-rose-400", bg: "bg-rose-500/10 border-rose-500/20", icon: "🔥", desc: "Win jika naik ≥1.5% dalam 1 hari" },
  SWING:    { label: "Swing",    color: "text-sky-400",  bg: "bg-sky-500/10 border-sky-500/20",   icon: "📈", desc: "Win jika naik ≥2% dalam 3 hari" },
  LONGTERM: { label: "Longterm", color: "text-emerald-400", bg: "bg-emerald-500/10 border-emerald-500/20", icon: "💎", desc: "Win jika naik ≥3% dalam 5 hari" },
};

export default function AccuracyPage() {
  const { data, isLoading } = useSWR("/api/analytics/accuracy", fetcher, { refreshInterval: 60000 });

  const stats   = data?.stats   || [];
  const recent  = data?.recent  || [];
  const total   = data?.total_tracked ?? 0;

  const overallWinRate = stats.length > 0
    ? stats.reduce((sum: number, s: any) => {
        const wr = s.win_rate_1d ?? s.win_rate_3d ?? s.win_rate_5d;
        return sum + (wr ?? 0);
      }, 0) / stats.filter((s: any) => s.total_calls > 0).length
    : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Header */}
      <div className="border-b border-white/[0.04] pb-4">
        <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-indigo-400" />
          Accuracy Tracker
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Track record prediksi AI vs harga nyata — validasi akurasi setiap rekomendasi.
        </p>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="premium-card p-4 text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Total Tracked</div>
          <div className="text-2xl font-bold font-mono text-slate-100">{total}</div>
          <div className="text-[10px] text-slate-600 mt-1">rekomendasi</div>
        </div>
        <div className="premium-card p-4 text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Overall Win Rate</div>
          <div className="text-2xl font-bold font-mono">
            {overallWinRate !== null ? (
              <span className={overallWinRate >= 55 ? "text-emerald-400" : "text-rose-400"}>
                {overallWinRate.toFixed(1)}%
              </span>
            ) : <span className="text-slate-600">—</span>}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">rata-rata semua kelas</div>
        </div>
        <div className="premium-card p-4 text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Best Class</div>
          <div className="text-sm font-bold text-indigo-300">
            {stats.length > 0
              ? (stats.reduce((best: any, s: any) => {
                  const wr = s.win_rate_1d ?? 0;
                  return (!best || wr > (best.win_rate_1d ?? 0)) ? s : best;
                }, null)?.classification ?? "—")
              : "—"}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">win rate tertinggi</div>
        </div>
        <div className="premium-card p-4 text-center">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Data Status</div>
          <div className="text-sm font-bold">
            {total === 0
              ? <span className="text-yellow-400 flex items-center justify-center gap-1"><Clock size={14}/> Belum ada data</span>
              : <span className="text-emerald-400 flex items-center justify-center gap-1"><CheckCircle size={14}/> Aktif</span>}
          </div>
          <div className="text-[10px] text-slate-600 mt-1">setelah scan dijalankan</div>
        </div>
      </div>

      {/* Stats Grid per Classification */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.entries(CLASS_CONFIG).map(([cls, cfg]) => {
          const s = stats.find((st: any) => st.classification === cls);
          return (
            <div key={cls} className={`premium-card p-5 space-y-4 border ${cfg.bg}`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-lg">{cfg.icon}</span>
                  <h3 className={`text-sm font-bold ${cfg.color} inline ml-2`}>{cfg.label}</h3>
                </div>
                <span className="text-[10px] text-slate-600 font-mono">{s?.total_calls ?? 0} calls</span>
              </div>
              <p className="text-[10px] text-slate-500">{cfg.desc}</p>

              <div className="space-y-2 border-t border-white/[0.04] pt-3">
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Win Rate 1 Hari</span>
                  <WinRateBadge rate={s?.win_rate_1d ?? null} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Win Rate 3 Hari</span>
                  <WinRateBadge rate={s?.win_rate_3d ?? null} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Win Rate 5 Hari</span>
                  <WinRateBadge rate={s?.win_rate_5d ?? null} />
                </div>
              </div>

              <div className="space-y-2 border-t border-white/[0.04] pt-3">
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Avg Return 1H</span>
                  <ReturnBadge ret={s?.avg_return_1d ?? null} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Avg Return 3H</span>
                  <ReturnBadge ret={s?.avg_return_3d ?? null} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Avg Return 5H</span>
                  <ReturnBadge ret={s?.avg_return_5d ?? null} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Calls Table */}
      <div className="premium-card p-5 space-y-4">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-2">
          <Target size={12} />
          Riwayat Rekomendasi Terbaru
        </h3>

        {total === 0 ? (
          <div className="py-10 text-center">
            <AlertCircle className="h-8 w-8 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-500 text-xs font-mono">Belum ada data tracking.</p>
            <p className="text-slate-600 text-xs mt-1">Jalankan Scan dari halaman utama untuk mulai mencatat rekomendasi.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.04] text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                  <th className="pb-3">Tanggal</th>
                  <th className="pb-3">Ticker</th>
                  <th className="pb-3">Kelas</th>
                  <th className="pb-3 text-right">Skor</th>
                  <th className="pb-3 text-right">Entry</th>
                  <th className="pb-3 text-right">1H Return</th>
                  <th className="pb-3 text-right">5H Return</th>
                  <th className="pb-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-xs">
                {recent.map((row: any, idx: number) => {
                  const isWin1d = row.return_1d !== null && row.return_1d >= 1.5;
                  const isLoss1d = row.return_1d !== null && row.return_1d < 0;
                  const cfg = CLASS_CONFIG[row.classification] || CLASS_CONFIG.SWING;
                  return (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 text-slate-500 font-mono">{row.recommendation_date}</td>
                      <td className="py-3 font-mono font-bold text-indigo-400">{row.ticker?.replace(".JK", "")}</td>
                      <td className="py-3">
                        <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border ${cfg.bg} ${cfg.color}`}>
                          {row.classification}
                        </span>
                      </td>
                      <td className="py-3 text-right font-mono text-slate-300">{row.opportunity_score?.toFixed(0)}</td>
                      <td className="py-3 text-right font-mono text-slate-300">
                        {row.entry_price ? `Rp ${row.entry_price.toLocaleString("id-ID")}` : "—"}
                      </td>
                      <td className="py-3 text-right">
                        <ReturnBadge ret={row.return_1d} />
                      </td>
                      <td className="py-3 text-right">
                        <ReturnBadge ret={row.return_5d} />
                      </td>
                      <td className="py-3 text-center">
                        {row.return_1d === null ? (
                          <span className="text-slate-600"><Clock size={12} className="inline" /></span>
                        ) : isWin1d ? (
                          <CheckCircle size={13} className="text-emerald-400 inline" />
                        ) : isLoss1d ? (
                          <XCircle size={13} className="text-rose-400 inline" />
                        ) : (
                          <span className="text-yellow-400 text-[10px] font-bold">~</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";
