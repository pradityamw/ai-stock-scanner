"use client";

import React, { useState } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import {
  Cpu,
  TrendingUp,
  Award,
  Download,
  Calendar,
  DollarSign,
  Play,
  CheckCircle,
  XCircle,
  AlertCircle,
  BarChart3,
  Percent,
  Search,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Brain
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  Cell,
  CartesianGrid
} from "recharts";

// Helper fetcher
const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function LearningPage() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "backtest" | "dataset">("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedRow, setExpandedRow] = useState<number | null>(null);

  // Backtest form state
  const [backtestParams, setBacktestParams] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
    strategy: "ALL",
    initialCapital: "100000000",
    riskPerTrade: "1",
  });
  const [backtestResult, setBacktestResult] = useState<any>(null);
  const [isBacktesting, setIsBacktesting] = useState(false);

  // Data queries
  const { data: analytics, error: analyticsError, isLoading: analyticsLoading, mutate: mutateAnalytics } = useSWR(
    "/api/scanner/learning/analytics",
    fetcher
  );

  const { data: dataset, error: datasetError, isLoading: datasetLoading } = useSWR(
    "/api/scanner/learning/dataset",
    fetcher
  );

  const handleRunBacktest = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBacktesting(true);
    try {
      const res = await fetch("/api/scanner/learning/backtest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: backtestParams.startDate,
          endDate: backtestParams.endDate,
          strategy: backtestParams.strategy,
          initialCapital: Number(backtestParams.initialCapital),
          riskPerTrade: Number(backtestParams.riskPerTrade),
        }),
      });
      const data = await res.json();
      setBacktestResult(data);
    } catch (err) {
      console.error("Backtest execution failed:", err);
    } finally {
      setIsBacktesting(false);
    }
  };

  const handleTriggerOutcomeUpdate = async () => {
    const confirm = window.confirm("Trigger outcome evaluation manually? This fetches prices from Yahoo Finance.");
    if (!confirm) return;
    try {
      const res = await fetch("/api/cron/update-outcomes");
      const data = await res.json();
      alert(data.message || "Outcomes updated!");
      mutateAnalytics();
    } catch (err: any) {
      alert("Error: " + err.message);
    }
  };

  const downloadDataset = (format: "csv" | "json") => {
    window.open(`/api/scanner/learning/dataset?format=${format}`, "_blank");
  };

  // Compute overall stats
  const totalSignals = analytics?.total_records || 0;
  const strategies = analytics?.strategyStats || [];
  const evaluatedCount = strategies.reduce((acc: number, cur: any) => acc + cur.evaluated_signals, 0);
  const totalWins = strategies.reduce((acc: number, cur: any) => acc + Math.round((cur.win_rate / 100) * cur.evaluated_signals), 0);
  const overallWinRate = evaluatedCount > 0 ? (totalWins / evaluatedCount) * 100 : 0;
  const overallAvgReturn = evaluatedCount > 0 
    ? strategies.reduce((acc: number, cur: any) => acc + (cur.avg_return * cur.evaluated_signals), 0) / evaluatedCount
    : 0;

  // Search filter
  const filteredDataset = (dataset || []).filter((r: any) => {
    const term = searchTerm.toLowerCase();
    return (
      r.sector.toLowerCase().includes(term) ||
      r.recommendation.toLowerCase().includes(term) ||
      r.prediction_result.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Title Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.04] pb-5">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500/20 to-sky-500/10 border border-indigo-500/20 flex items-center justify-center">
              <Brain className="h-4 w-4 text-indigo-400" />
            </div>
            <h1 className="text-lg font-bold tracking-wide text-slate-100">
              Learning Center &amp; Analytics
            </h1>
          </div>
          <p className="text-xs text-slate-500 ml-10.5">
            Analisis akurasi sinyal, validasi prediksi harian, dan dataset latih Machine Learning (ML).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleTriggerOutcomeUpdate}
            className="px-3.5 py-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5"
          >
            <Cpu size={13} />
            Evaluasi Prediksi
          </button>
          <div className="flex items-center bg-white/[0.02] border border-white/[0.04] rounded-xl p-0.5">
            {[
              { id: "dashboard", label: "Overview & Features" },
              { id: "backtest", label: "Portfolio Backtest" },
              { id: "dataset", label: "Learning Dataset" }
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  activeTab === t.id
                    ? "bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Analytics Loading / Error States */}
      {analyticsLoading && (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <Cpu className="h-8 w-8 text-indigo-400 animate-spin" />
          <p className="text-xs text-slate-500 font-mono">Mengambil data analisis performa...</p>
        </div>
      )}

      {analyticsError && (
        <div className="premium-card p-6 text-center text-rose-400 font-mono text-xs">
          Gagal memuat data pembelajaran. Pastikan migrasi database `recommendation_history` telah dijalankan di Supabase.
        </div>
      )}

      {/* Tab Content 1: Dashboard & Features */}
      {analytics && activeTab === "dashboard" && (
        <div className="space-y-6">
          {/* Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="premium-card p-4.5 flex flex-col justify-between h-28">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Overall Win Rate</span>
              <div className="text-2xl font-black text-emerald-400 tracking-tight">
                {overallWinRate.toFixed(1)}%
              </div>
              <span className="text-[9px] text-slate-500 font-mono">Dari {evaluatedCount} sinyal ter-evaluasi</span>
            </div>
            <div className="premium-card p-4.5 flex flex-col justify-between h-28">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Avg Return / Trade</span>
              <div className="text-2xl font-black text-indigo-400 tracking-tight">
                {overallAvgReturn >= 0 ? "+" : ""}{overallAvgReturn.toFixed(2)}%
              </div>
              <span className="text-[9px] text-slate-500 font-mono">Hasil rata-rata 20 hari trading</span>
            </div>
            <div className="premium-card p-4.5 flex flex-col justify-between h-28">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Total Scanned Sinyal</span>
              <div className="text-2xl font-black text-slate-200 tracking-tight">
                {totalSignals}
              </div>
              <span className="text-[9px] text-slate-500 font-mono">Tersimpan dalam histori</span>
            </div>
            <div className="premium-card p-4.5 flex flex-col justify-between h-28">
              <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Most Predictive Feature</span>
              <div className="text-xs font-black text-indigo-300 line-clamp-1 uppercase tracking-wider">
                {analytics.mostPredictive?.[0]?.feature || "N/A"}
              </div>
              <span className="text-[9px] text-emerald-400 font-mono font-bold">
                Win Rate: {analytics.mostPredictive?.[0]?.win_rate || 0}%
              </span>
            </div>
          </div>

          {/* Strategy Breakdown Table */}
          <div className="premium-card p-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
              <TrendingUp size={13} className="text-indigo-400" />
              Performa Berdasarkan Strategi
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.04] text-[9px] font-bold text-slate-500 font-mono uppercase tracking-wider">
                    <th className="py-2.5">Strategi</th>
                    <th className="py-2.5">Win Rate</th>
                    <th className="py-2.5">Avg Return</th>
                    <th className="py-2.5">Holding Period</th>
                    <th className="py-2.5">Max DD</th>
                    <th className="py-2.5">Profit Factor</th>
                    <th className="py-2.5">Sharpe</th>
                    <th className="py-2.5">Avg R:R</th>
                    <th className="py-2.5">Total Sinyal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.03] text-xs">
                  {strategies.map((s: any) => (
                    <tr key={s.strategy} className="hover:bg-white/[0.01]">
                      <td className="py-3 font-bold text-slate-300">{s.strategy}</td>
                      <td className="py-3 font-mono font-bold text-emerald-400">{s.win_rate}%</td>
                      <td className="py-3 font-mono font-bold text-indigo-300">{s.avg_return >= 0 ? "+" : ""}{s.avg_return}%</td>
                      <td className="py-3 font-mono text-slate-400">{s.avg_holding_days} Hari</td>
                      <td className="py-3 font-mono text-rose-400">{s.max_drawdown}%</td>
                      <td className="py-3 font-mono text-slate-300">{s.profit_factor}x</td>
                      <td className="py-3 font-mono text-slate-300">{s.sharpe_ratio}</td>
                      <td className="py-3 font-mono text-slate-400">1 : {s.avg_risk_reward}</td>
                      <td className="py-3 font-mono text-slate-500">{s.total_signals}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Opportunity Score Brackets */}
            <div className="premium-card p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Award size={13} className="text-indigo-400" />
                Win Rate Berdasarkan Rentang Opportunity Score
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.scoreStats} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                    <XAxis dataKey="bracket" tick={{ fill: "#64748b", fontSize: 9 }} stroke="rgba(255,255,255,0.04)" />
                    <YAxis tick={{ fill: "#64748b", fontSize: 9 }} stroke="rgba(255,255,255,0.04)" unit="%" />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12 }}
                      labelStyle={{ color: "#94a3b8", fontWeight: "bold", fontSize: 10 }}
                      itemStyle={{ color: "#6366f1", fontSize: 11 }}
                    />
                    <Bar dataKey="win_rate" radius={[8, 8, 0, 0]}>
                      {(analytics.scoreStats || []).map((entry: any, index: number) => {
                        const colors = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444"];
                        return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} fillOpacity={0.7} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Feature Predictive win rates list */}
            <div className="premium-card p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Brain size={13} className="text-indigo-400" />
                Akurasi Indikator &amp; Kondisi Pasar
              </h3>
              <div className="space-y-3.5">
                {analytics.indicatorStats?.map((ind: any) => (
                  <div key={ind.feature} className="p-3 bg-white/[0.01] border border-white/[0.03] rounded-xl flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-300">{ind.feature}</div>
                      <div className="text-[9px] text-slate-500 font-mono mt-0.5">Sinyal terdeteksi: {ind.count}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-black font-mono text-emerald-400">{ind.win_rate}% Win</div>
                      <div className="text-[9px] font-mono text-indigo-400 mt-0.5">{ind.avg_return >= 0 ? "+" : ""}{ind.avg_return}% Return</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sector Stats & Regimes */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="premium-card p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">Win Rate Berdasarkan Sektor</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {analytics.sectorStats?.slice(0, 8).map((sec: any) => (
                  <div key={sec.sector} className="flex items-center justify-between text-xs py-1.5 border-b border-white/[0.02]">
                    <span className="font-semibold text-slate-400">{sec.sector}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-slate-500">({sec.count} signals)</span>
                      <span className="font-mono font-bold text-emerald-400">{sec.win_rate}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="premium-card p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">Win Rate Berdasarkan Rezim IHSG</h3>
              <div className="space-y-4">
                {analytics.regimeStats?.map((reg: any) => (
                  <div key={reg.regime} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold text-slate-300">
                      <span>IHSG {reg.regime}</span>
                      <span className="font-mono text-emerald-400">{reg.win_rate}% Win</span>
                    </div>
                    <div className="w-full bg-white/[0.02] border border-white/[0.04] h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-indigo-500 to-sky-500 h-full rounded-full"
                        style={{ width: `${reg.win_rate}%` }}
                      ></div>
                    </div>
                    <div className="text-[9px] text-slate-500 font-mono">Sinyal terevaluasi: {reg.count}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content 2: Portfolio Backtest */}
      {activeTab === "backtest" && (
        <div className="space-y-6">
          {/* Inputs Form */}
          <div className="premium-card p-5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-4 flex items-center gap-2">
              <Calendar size={13} className="text-indigo-400" />
              Parameter Simulasi Backtest
            </h3>
            <form onSubmit={handleRunBacktest} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Start Date</label>
                <input
                  type="date"
                  value={backtestParams.startDate}
                  onChange={(e) => setBacktestParams({ ...backtestParams, startDate: e.target.value })}
                  className="w-full bg-slate-950/60 border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none focus:border-indigo-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">End Date</label>
                <input
                  type="date"
                  value={backtestParams.endDate}
                  onChange={(e) => setBacktestParams({ ...backtestParams, endDate: e.target.value })}
                  className="w-full bg-slate-950/60 border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none focus:border-indigo-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Strategy Selection</label>
                <select
                  value={backtestParams.strategy}
                  onChange={(e) => setBacktestParams({ ...backtestParams, strategy: e.target.value })}
                  className="w-full bg-slate-950/60 border border-white/[0.06] rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-300 focus:outline-none focus:border-indigo-500 transition-all"
                >
                  <option value="ALL">All Strategies</option>
                  <option value="INTRADAY">INTRADAY</option>
                  <option value="SWING">SWING</option>
                  <option value="LONGTERM">LONGTERM</option>
                </select>
              </div>
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Capital (IDR)</label>
                <input
                  type="number"
                  value={backtestParams.initialCapital}
                  onChange={(e) => setBacktestParams({ ...backtestParams, initialCapital: e.target.value })}
                  className="w-full bg-slate-950/60 border border-white/[0.06] rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 focus:outline-none focus:border-indigo-500 transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={isBacktesting}
                className="w-full py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10"
              >
                {isBacktesting ? (
                  <>
                    <Cpu size={13} className="animate-spin" />
                    Simulating...
                  </>
                ) : (
                  <>
                    <Play size={13} />
                    Run Simulation
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Results Overview */}
          {backtestResult && (
            <div className="space-y-6">
              {/* Backtest Stats */}
              <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                <div className="premium-card p-4.5 flex flex-col justify-between h-24">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Total Return</span>
                  <div className={`text-xl font-black tracking-tight ${backtestResult.total_return >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {backtestResult.total_return_pct >= 0 ? "+" : ""}{backtestResult.total_return_pct}%
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">Rp {backtestResult.total_return.toLocaleString("id-ID")}</span>
                </div>
                <div className="premium-card p-4.5 flex flex-col justify-between h-24">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Win Rate</span>
                  <div className="text-xl font-black text-slate-200 tracking-tight">
                    {backtestResult.win_rate}%
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">Dari {backtestResult.total_trades} total trades</span>
                </div>
                <div className="premium-card p-4.5 flex flex-col justify-between h-24">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Max Drawdown</span>
                  <div className="text-xl font-black text-rose-400 tracking-tight">
                    {backtestResult.max_drawdown}%
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">Maximum portfolio decline</span>
                </div>
                <div className="premium-card p-4.5 flex flex-col justify-between h-24">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Profit Factor</span>
                  <div className="text-xl font-black text-indigo-400 tracking-tight">
                    {backtestResult.profit_factor}x
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">Gross Profit / Gross Loss</span>
                </div>
                <div className="premium-card p-4.5 flex flex-col justify-between h-24">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Final Equity</span>
                  <div className="text-xl font-black text-emerald-400 tracking-tight">
                    Rp {backtestResult.final_capital.toLocaleString("id-ID")}
                  </div>
                  <span className="text-[9px] text-slate-500 font-mono">Initial: Rp {backtestResult.initial_capital.toLocaleString("id-ID")}</span>
                </div>
              </div>

              {/* Equity Curve Chart */}
              <div className="premium-card p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">Equity Growth Curve</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={backtestResult.equityCurve} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorCapital" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                          <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                      <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 9 }} stroke="rgba(255,255,255,0.04)" />
                      <YAxis
                        tick={{ fill: "#64748b", fontSize: 9 }}
                        stroke="rgba(255,255,255,0.04)"
                        tickFormatter={(v) => `Rp ${(v / 1e6).toFixed(0)}M`}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: "#0f172a", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 12 }}
                        labelStyle={{ color: "#94a3b8", fontWeight: "bold", fontSize: 10 }}
                        formatter={(val: any) => [`Rp ${val.toLocaleString("id-ID")}`, "Equity"]}
                      />
                      <Area type="monotone" dataKey="capital" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorCapital)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Best/Worst trades */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="premium-card p-4 flex items-center justify-between border-l-4 border-l-emerald-500">
                  <div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Best Trade</span>
                    <div className="text-sm font-bold text-slate-200 mt-1">{backtestResult.bestTrade?.ticker}</div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{backtestResult.bestTrade?.date} · {backtestResult.bestTrade?.recommendation}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-emerald-400">+{backtestResult.bestTrade?.trade_return}%</div>
                    <div className="text-[9px] text-slate-500 font-mono">Rp {backtestResult.bestTrade?.pnl?.toLocaleString("id-ID")}</div>
                  </div>
                </div>

                <div className="premium-card p-4 flex items-center justify-between border-l-4 border-l-rose-500">
                  <div>
                    <span className="text-[9px] font-bold uppercase tracking-widest text-slate-500">Worst Trade</span>
                    <div className="text-sm font-bold text-slate-200 mt-1">{backtestResult.worstTrade?.ticker}</div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{backtestResult.worstTrade?.date} · {backtestResult.worstTrade?.recommendation}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-black text-rose-400">{backtestResult.worstTrade?.trade_return}%</div>
                    <div className="text-[9px] text-slate-500 font-mono">Rp {backtestResult.worstTrade?.pnl?.toLocaleString("id-ID")}</div>
                  </div>
                </div>
              </div>

              {/* Trade Log Table */}
              <div className="premium-card p-5 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400">Simulated Trades Log</h3>
                <div className="overflow-x-auto max-h-[30rem]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/[0.04] text-[9px] font-bold text-slate-500 font-mono uppercase tracking-wider">
                        <th className="py-2">Date</th>
                        <th className="py">Ticker</th>
                        <th className="py">Strategy</th>
                        <th className="py">Entry</th>
                        <th className="py">Exit Target (TP/SL)</th>
                        <th className="py">Return</th>
                        <th className="py">Profit / Loss</th>
                        <th className="py">Holding</th>
                        <th className="py">Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.03] text-xs">
                      {backtestResult.trades.map((t: any, index: number) => (
                        <tr key={index} className="hover:bg-white/[0.01]">
                          <td className="py-3 font-mono text-[10px] text-slate-500">{t.date}</td>
                          <td className="py-3 font-bold text-slate-300">{t.ticker}</td>
                          <td className="py-3 text-slate-400">{t.recommendation}</td>
                          <td className="py-3 font-mono">Rp {t.entry_price.toLocaleString("id-ID")}</td>
                          <td className="py-3 font-mono text-[10px] text-slate-500">
                            {t.tp ? `TP ${t.tp}` : "–"} / {t.sl ? `SL ${t.sl}` : "–"}
                          </td>
                          <td className={`py-3 font-mono font-bold ${t.trade_return >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {t.trade_return >= 0 ? "+" : ""}{t.trade_return}%
                          </td>
                          <td className={`py-3 font-mono font-bold ${t.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            Rp {t.pnl.toLocaleString("id-ID")}
                          </td>
                          <td className="py-3 text-slate-400">{t.holding_days} Days</td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border ${
                              t.result === "SUCCESS" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25" :
                              t.result === "FAILED" ? "text-rose-400 bg-rose-500/10 border-rose-500/25" :
                              "text-slate-400 bg-white/[0.04] border-white/[0.06]"
                            }`}>
                              {t.result}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab Content 3: Dataset & History */}
      {activeTab === "dataset" && (
        <div className="space-y-6">
          {/* Header Actions */}
          <div className="premium-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2">
                <Brain size={13} className="text-indigo-400" />
                Dataset Pembelajaran Machine Learning (ML)
              </h3>
              <p className="text-[10px] text-slate-500 font-mono mt-1">
                Data latih bersih berupa snapshot indikator teknikal/flow sebelum rilis rekomendasi dan hasil akhir return (5d, 10d, 20d).
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => downloadDataset("json")}
                className="px-3.5 py-2 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5"
              >
                <Download size={12} />
                Export JSON
              </button>
              <button
                onClick={() => downloadDataset("csv")}
                className="px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20 rounded-xl text-xs font-bold transition-all active:scale-95 flex items-center gap-1.5"
              >
                <Download size={12} />
                Export CSV
              </button>
            </div>
          </div>

          {/* Dataset Table */}
          <div className="premium-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-white/[0.04]">
              <div className="relative w-full max-w-sm">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
                  <Search size={13} />
                </span>
                <input
                  type="text"
                  placeholder="Filter by strategy, sector, result..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-slate-950/60 border border-white/[0.06] rounded-xl pl-9 pr-4 py-2 text-xs text-slate-300 focus:outline-none focus:border-indigo-500 transition-all font-mono"
                />
              </div>
              <span className="text-[10px] text-slate-500 font-mono">
                Showing {filteredDataset.length} of {dataset?.length || 0} training rows
              </span>
            </div>

            {datasetLoading && (
              <div className="flex flex-col items-center justify-center py-20 space-y-3">
                <Cpu className="h-8 w-8 text-indigo-400 animate-spin" />
                <p className="text-xs text-slate-500 font-mono">Mengambil baris dataset latih...</p>
              </div>
            )}

            {datasetError && (
              <div className="text-center py-10 text-rose-400 font-mono text-xs">
                Gagal memuat dataset dari database.
              </div>
            )}

            {dataset && !datasetLoading && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.04] text-[9px] font-bold text-slate-500 font-mono uppercase tracking-wider">
                      <th className="py-2.5">Tech</th>
                      <th className="py-2.5">Flow</th>
                      <th className="py-2.5">Fund</th>
                      <th className="py-2.5">Risk</th>
                      <th className="py-2.5">Market</th>
                      <th className="py-2.5">News</th>
                      <th className="py-2.5">RS</th>
                      <th className="py-2.5">Timing</th>
                      <th className="py-2.5">Sector</th>
                      <th className="py-2.5">Liq</th>
                      <th className="py-2.5">Recommend</th>
                      <th className="py-2.5">Ret 5d</th>
                      <th className="py-2.5">Ret 10d</th>
                      <th className="py-2.5">Ret 20d</th>
                      <th className="py-2.5">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.03] text-xs font-mono">
                    {filteredDataset.slice(0, 100).map((r: any, idx: number) => (
                      <React.Fragment key={idx}>
                        <tr
                          onClick={() => setExpandedRow(expandedRow === idx ? null : idx)}
                          className="hover:bg-white/[0.01] cursor-pointer"
                        >
                          <td className="py-3 text-slate-400">{r.technical_score}</td>
                          <td className="py-3 text-slate-400">{r.flow_score}</td>
                          <td className="py-3 text-slate-400">{r.fundamental_score}</td>
                          <td className="py-3 text-slate-400">{r.risk_score}</td>
                          <td className="py-3 text-slate-400">{r.market_score}</td>
                          <td className="py-3 text-slate-400">{r.news_score}</td>
                          <td className="py-3 text-slate-400">{(r.relative_strength * 100).toFixed(1)}%</td>
                          <td className="py-3 text-slate-400">{r.entry_timing}</td>
                          <td className="py-3 text-slate-300 truncate max-w-[80px]">{r.sector}</td>
                          <td className="py-3 text-slate-300">{r.liquidity}</td>
                          <td className="py-3 font-bold text-slate-200">{r.recommendation}</td>
                          <td className={`py-3 font-bold ${r.return_5d >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {r.return_5d !== null ? `${(r.return_5d * 100).toFixed(1)}%` : "–"}
                          </td>
                          <td className={`py-3 font-bold ${r.return_10d >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {r.return_10d !== null ? `${(r.return_10d * 100).toFixed(1)}%` : "–"}
                          </td>
                          <td className={`py-3 font-bold ${r.return_20d >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {r.return_20d !== null ? `${(r.return_20d * 100).toFixed(1)}%` : "–"}
                          </td>
                          <td className="py-3">
                            <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase border ${
                              r.prediction_result === "SUCCESS" ? "text-emerald-400 bg-emerald-500/10 border-emerald-500/25" :
                              r.prediction_result === "FAILED" ? "text-rose-400 bg-rose-500/10 border-rose-500/25" :
                              "text-slate-400 bg-white/[0.04] border-white/[0.06]"
                            }`}>
                              {r.prediction_result}
                            </span>
                          </td>
                        </tr>
                        {expandedRow === idx && (
                          <tr className="bg-slate-950/30">
                            <td colSpan={15} className="p-4 text-xs font-sans text-slate-400 border-t border-white/[0.02]">
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <div>
                                  <span className="block text-[8px] font-bold text-slate-500 uppercase font-mono">Foreign Flow</span>
                                  <span className="font-semibold text-slate-300 font-mono mt-0.5 block">{r.foreign_flow}</span>
                                </div>
                                <div className="col-span-3">
                                  <span className="block text-[8px] font-bold text-slate-500 uppercase font-mono">Learning Vector (Raw Features Array)</span>
                                  <span className="font-mono text-[10px] text-slate-400 mt-0.5 block break-all">
                                    [{r.technical_score}, {r.flow_score}, {r.fundamental_score}, {r.risk_score}, {r.market_score}, {r.news_score}, {r.relative_strength}, {r.entry_timing}, "{r.sector}", "{r.liquidity}", "{r.foreign_flow}", "{r.recommendation}"]
                                  </span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
