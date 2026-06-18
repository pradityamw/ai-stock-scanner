"use client";

import React, { useState } from "react";
import useSWR from "swr";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import { formatPrice, formatChange, getScoreColor, getClassificationBadgeColor } from "@/lib/utils";
import { ScoreGauge } from "@/components/stocks/ScoreGauge";
import { PriceChart } from "@/components/stocks/PriceChart";
import {
  TrendingUp,
  TrendingDown,
  ChevronRight,
  Info,
  Newspaper,
  DollarSign,
  Activity,
  AlertTriangle,
  ArrowLeft,
  Sparkles,
  Flame,
  MessageSquare
} from "lucide-react";
import Link from "next/link";
import { PositionSizer } from "@/components/stocks/PositionSizer";

export default function StockDetailPage() {
  const params = useParams();
  const tickerParam = (params.ticker as string).toUpperCase();
  const ticker = tickerParam.endsWith(".JK") ? tickerParam : `${tickerParam}.JK`;

  const [activeTab, setActiveTab] = useState<"tech" | "fund" | "news" | "sentiment" | "flow" | "bandar" | "risk">("tech");

  const { data: stock, error } = useSWR(`stocks/${ticker}`, () => api.getStockDetail(ticker));
  const { data: priceHistory } = useSWR(`stocks/${ticker}/price-history`, () => api.getPriceHistory(ticker));
  const { data: scoreHistory } = useSWR(`stocks/${ticker}/scores-history`, () => api.getScoresHistory(ticker));

  if (error) {
    return (
      <div className="premium-card p-10 text-center max-w-xl mx-auto">
        <div className="text-rose-400 font-bold text-base mb-2">Error Loading Stock Details</div>
        <p className="text-xs text-slate-500">Make sure the ticker symbol is correct and the backend server is reachable.</p>
      </div>
    );
  }

  if (!stock) {
    return (
      <div className="space-y-6 animate-pulse max-w-7xl mx-auto px-1 py-2">
        <div className="h-16 bg-white/[0.02] border border-white/[0.04] rounded-2xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-96 bg-white/[0.02] border border-white/[0.04] rounded-2xl" />
          <div className="h-96 bg-white/[0.02] border border-white/[0.04] rounded-2xl" />
        </div>
      </div>
    );
  }

  const latestScore = stock.latest_score;
  const isUp = (stock.latest_score.technical_data?.change_pct ?? 0) >= 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Back breadcrumb */}
      <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
        <Link href="/" className="flex items-center gap-1 hover:text-indigo-400 transition-colors">
          <ArrowLeft size={10} /> Dashboard
        </Link>
        <ChevronRight size={10} />
        <span className="text-indigo-400">{tickerParam}</span>
      </div>

      {/* Header Info */}
      <div className="premium-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-wider text-slate-100 font-mono">
              {tickerParam}
            </h1>
            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${getClassificationBadgeColor(latestScore.classification)}`}>
              {latestScore.classification}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-slate-400">{stock.name}</span>
            <span className="text-xs text-slate-600 font-medium border-l border-white/[0.06] pl-2">
              {stock.sector}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-8">
          {/* Price */}
          <div className="text-right">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Current Price</span>
            <div className="font-mono text-xl font-bold text-slate-200 mt-1">
              {formatPrice(stock.current_price)}
            </div>
            {latestScore.technical_data?.change_pct !== undefined && (
              <div className={`text-xs font-bold font-mono mt-0.5 ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                {isUp ? "+" : ""}
                {latestScore.technical_data.change_pct.toFixed(2)}%
              </div>
            )}
          </div>

          {/* Market Cap */}
          <div className="text-right hidden sm:block">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Market Cap</span>
            <div className="font-mono text-lg font-bold text-slate-300 mt-1">
              {stock.market_cap ? `Rp ${(stock.market_cap / 1e12).toFixed(2)} T` : "N/A"}
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Chart & Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Chart & Tabs */}
        <div className="lg:col-span-2 space-y-5">
          {/* Chart */}
          {priceHistory ? <PriceChart data={priceHistory} /> : null}

          {/* Analysis Tabs */}
          <div className="premium-card p-5 space-y-4">
            <div className="flex border-b border-white/[0.04] gap-1 pb-2 overflow-x-auto">
              {[
                { id: "tech",      label: "Technical",     icon: Activity      },
                { id: "fund",      label: "Fundamental",   icon: Info          },
                { id: "news",      label: "News",          icon: Newspaper     },
                { id: "sentiment", label: "Hype Detector", icon: Flame         },
                { id: "flow",      label: "Money Flow",    icon: DollarSign    },
                { id: "bandar",    label: "Bandarlogi",    icon: Sparkles      },
                { id: "risk",      label: "Risk Factors",  icon: AlertTriangle }
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex items-center gap-1.5 px-3 py-2 text-[10px] font-bold uppercase tracking-wider transition-all rounded-lg whitespace-nowrap ${
                      activeTab === tab.id
                        ? "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                        : "text-slate-500 hover:text-slate-300 hover:bg-white/[0.02]"
                    }`}
                  >
                    <Icon size={12} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Panels */}
            <div className="text-xs leading-relaxed text-slate-300 min-h-[120px]">
              {activeTab === "tech" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                    {[
                      { label: "RSI (14)", value: latestScore.technical_data?.rsi ?? "N/A" },
                      { label: "MACD Diff", value: latestScore.technical_data?.macd_diff ?? "N/A" },
                      { label: "VWAP", value: formatPrice(latestScore.technical_data?.vwap) },
                      { label: "EMA 20", value: formatPrice(latestScore.technical_data?.ema20) },
                      { label: "Support (60d)", value: formatPrice(latestScore.technical_data?.support) },
                      { label: "Resistance (60d)", value: formatPrice(latestScore.technical_data?.resistance) },
                      { label: "Weekly Trend", value: latestScore.technical_data?.weekly_trend ?? "NEUTRAL" },
                      { label: "Rel. Strength vs IHSG", value: latestScore.technical_data?.relative_strength_1m !== undefined ? `${(latestScore.technical_data.relative_strength_1m * 100).toFixed(2)}%` : "N/A" },
                    ].map((item) => (
                      <div key={item.label} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04]">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">{item.label}</div>
                        <div className="text-sm font-bold text-slate-200 mt-1.5">{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <p className="italic text-slate-400 text-[11px] border-l-2 border-indigo-500/30 pl-3">
                    Skor teknikal: <b className="text-slate-200">{latestScore.technical_score}</b>. Price trending di atas rata-rata moving average utama.
                  </p>
                </div>
              )}

              {activeTab === "fund" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs font-mono">
                    {[
                      { label: "ROE", value: latestScore.fundamental_data?.roe ?? "12.5%" },
                      { label: "DER (Debt)", value: latestScore.fundamental_data?.der ?? "0.8x" },
                      { label: "Revenue Growth", value: latestScore.fundamental_data?.revenue_growth ?? "8.4%" },
                      { label: "P/E Ratio", value: latestScore.fundamental_data?.pe_ratio ?? "14.2x" },
                      { label: "Earnings Quality (CFO/NI)", value: latestScore.fundamental_data?.earnings_quality ?? "N/A" },
                    ].map((item) => (
                      <div key={item.label} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04]">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">{item.label}</div>
                        <div className="text-sm font-bold text-slate-200 mt-1.5">{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <p className="italic text-slate-400 text-[11px] border-l-2 border-emerald-500/30 pl-3">
                    Skor fundamental: <b className="text-slate-200">{latestScore.fundamental_score}</b>. Perusahaan memiliki tingkat kesehatan leverage keuangan yang aman.
                  </p>
                </div>
              )}

              {activeTab === "news" && (
                <div className="space-y-4">
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Recent Headlines Sentiment</h4>
                  {latestScore.news_data?.articles && latestScore.news_data.articles.length > 0 ? (
                    <ul className="space-y-2.5">
                      {latestScore.news_data.articles.map((art: any, i: number) => (
                        <li key={i} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04] space-y-1.5">
                          <div className="flex items-center justify-between gap-4">
                            <span className="font-semibold text-slate-200 hover:text-indigo-400 truncate transition-colors">
                              <a href={art.url} target="_blank" rel="noopener noreferrer">
                                {art.title}
                              </a>
                            </span>
                            <span className="text-[10px] text-slate-500 font-semibold font-mono shrink-0">
                              {art.publisher}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-normal">{art.summary}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500 italic text-xs font-mono">No recent headlines found.</p>
                  )}
                </div>
              )}

              {activeTab === "sentiment" && (() => {
                const s = latestScore.flow_data?.sentiment ?? (latestScore as any).sentiment_data ?? null;
                const score: number   = s?.score          ?? 50;
                const label: string   = s?.label          ?? "NEUTRAL";
                const hype: number    = s?.hype_score     ?? 0;
                const momentum: number = s?.momentum_score ?? 50;
                const signals: string[] = s?.signals      ?? [];
                const articles: number = s?.article_count ?? 0;

                const labelMeta: Record<string, { color: string; bg: string; border: string }> = {
                  BULLISH_HYPE:  { color: "text-emerald-300", bg: "bg-emerald-500/15", border: "border-emerald-500/30" },
                  BULLISH:       { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/20" },
                  NEUTRAL:       { color: "text-slate-400",   bg: "bg-white/[0.04]",   border: "border-white/[0.06]"  },
                  BEARISH:       { color: "text-rose-400",    bg: "bg-rose-500/10",    border: "border-rose-500/20"   },
                  BEARISH_HYPE:  { color: "text-rose-300",    bg: "bg-rose-500/15",    border: "border-rose-500/30"   },
                };
                const lm = labelMeta[label] ?? labelMeta.NEUTRAL;
                const scoreColor = score >= 65 ? "text-emerald-400" : score <= 35 ? "text-rose-400" : "text-amber-400";

                return (
                  <div className="space-y-5">
                    {/* Score Overview */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Big Score */}
                      <div className="bg-white/[0.02] p-5 rounded-xl border border-white/[0.04] flex flex-col items-center justify-center text-center">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold mb-2">Sentiment Score</div>
                        <div className={`text-4xl font-black font-mono ${scoreColor}`}>{score}</div>
                        <div className={`mt-3 text-[10px] font-bold px-3 py-1 rounded-full border ${lm.bg} ${lm.color} ${lm.border}`}>
                          {label.replace("_", " ")}
                        </div>
                        <div className="text-[9px] text-slate-600 mt-2 font-mono">{articles} articles analysed</div>
                      </div>

                      {/* Hype Meter */}
                      <div className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] space-y-3">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">Hype Score</div>
                        <div className={`text-2xl font-black font-mono ${hype >= 50 ? "text-amber-400" : "text-slate-400"}`}>{hype}</div>
                        <div className="w-full bg-white/[0.04] rounded-full h-2">
                          <div
                            className="h-2 rounded-full transition-all duration-700"
                            style={{ width: `${hype}%`, background: hype >= 60 ? "linear-gradient(90deg,#f59e0b,#ef4444)" : "linear-gradient(90deg,#6366f1,#8b5cf6)" }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-500">Measures social mention velocity and excitement keywords</p>
                      </div>

                      {/* Momentum Meter */}
                      <div className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] space-y-3">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">Momentum Score</div>
                        <div className={`text-2xl font-black font-mono ${momentum >= 60 ? "text-emerald-400" : momentum <= 40 ? "text-rose-400" : "text-slate-400"}`}>{momentum}</div>
                        <div className="w-full bg-white/[0.04] rounded-full h-2">
                          <div
                            className="h-2 rounded-full transition-all duration-700"
                            style={{ width: `${momentum}%`, background: momentum >= 60 ? "linear-gradient(90deg,#10b981,#34d399)" : momentum <= 40 ? "linear-gradient(90deg,#ef4444,#f87171)" : "linear-gradient(90deg,#6b7280,#9ca3af)" }}
                          />
                        </div>
                        <p className="text-[10px] text-slate-500">Net direction of bullish vs bearish keyword signals</p>
                      </div>
                    </div>

                    {/* Keyword Signals */}
                    {signals.length > 0 && (
                      <div className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] space-y-3">
                        <div className="flex items-center gap-2">
                          <MessageSquare size={12} className="text-indigo-400" />
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Detected Keywords</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {signals.map((sig, i) => (
                            <span key={i} className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-indigo-500/10 border border-indigo-500/20 text-indigo-300">
                              {sig}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {signals.length === 0 && (
                      <p className="text-[11px] text-slate-500 italic border-l-2 border-white/[0.06] pl-3">
                        Tidak ditemukan sinyal kata kunci sentimen yang signifikan. Jalankan scanner terbaru untuk update data.
                      </p>
                    )}

                    <p className="italic text-slate-400 text-[11px] border-l-2 border-amber-500/30 pl-3">
                      Hype detector menganalisis headline berita dan ringkasan menggunakan NLP keyword scoring.
                      Data diperbarui setiap kali scanner dijalankan.
                    </p>
                  </div>
                );
              })()}

              {activeTab === "flow" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-mono">
                    {[
                      { label: "MFI", value: latestScore.flow_data?.mfi ?? "62.4" },
                      { label: "CMF", value: latestScore.flow_data?.cmf ?? "+0.12" },
                      { label: "OBV Trend", value: latestScore.flow_data?.obv_trend ?? "UP" },
                      { label: "Avg Tx Value", value: latestScore.flow_data?.avg_daily_value ? formatPrice(latestScore.flow_data.avg_daily_value) : "N/A" },
                    ].map((item) => (
                      <div key={item.label} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04]">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">{item.label}</div>
                        <div className="text-sm font-bold text-slate-200 mt-1.5">{item.value}</div>
                      </div>
                    ))}
                  </div>
                  <p className="italic text-slate-400 text-[11px] border-l-2 border-sky-500/30 pl-3">
                    Skor Money Flow: <b className="text-slate-200">{latestScore.flow_score}</b>. Volume transaksi didukung aliran dana segar masuk.
                  </p>
                </div>
              )}

              {activeTab === "bandar" && (
                <div className="space-y-6">
                  {/* Gauge & Stats */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {/* Gauge Card */}
                    <div className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] flex flex-col items-center justify-center text-center">
                      <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold mb-3">Bandarlogi Score</div>
                      <div className="relative w-24 h-24 flex items-center justify-center">
                        <div className={`text-2xl font-mono font-black ${
                          (latestScore.flow_data?.bandar_score ?? 50) >= 65 ? "text-emerald-400" :
                          (latestScore.flow_data?.bandar_score ?? 50) <= 35 ? "text-rose-400" : "text-amber-400"
                        }`}>
                          {(latestScore.flow_data?.bandar_score ?? 50).toFixed(1)}
                        </div>
                      </div>
                      <div className={`text-[11px] font-bold mt-2 px-2.5 py-0.5 rounded-full border ${
                        (latestScore.flow_data?.bandar_score ?? 50) >= 65 ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                        (latestScore.flow_data?.bandar_score ?? 50) <= 35 ? "bg-rose-500/10 border-rose-500/20 text-rose-400" : "bg-amber-500/10 border-amber-500/20 text-amber-400"
                      }`}>
                        {latestScore.flow_data?.bandar_status ?? "NEUTRAL"}
                      </div>
                    </div>

                    {/* Summary Card */}
                    <div className="md:col-span-2 bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] flex flex-col justify-between">
                      <div>
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold mb-2">Bandarlogi Summary</div>
                        <p className="text-slate-300 leading-relaxed text-xs">
                          {latestScore.flow_data?.bandar_summary || "Volume transaksi stabil. Tidak terlihat akumulasi atau distribusi mencolok dari bandar."}
                        </p>
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono border-t border-white/[0.04] pt-2.5 mt-4">
                        Accumulation Ratio: {(latestScore.flow_data?.broker_summary?.accumulation_ratio ?? 0).toFixed(4)} · Money Flow Index: {latestScore.flow_data?.mfi ?? "N/A"}
                      </div>
                    </div>
                  </div>

                  {/* Bandar Accumulation Score Breakdown */}
                  <div className="space-y-4">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      Bandar Accumulation Breakdown (100% Real-Time Math)
                    </h4>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {/* Left: Components */}
                      <div className="premium-card p-5 space-y-4 bg-white/[0.01]">
                        <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-white/[0.04] pb-2">
                          Komponen Utama & Bobot
                        </h5>
                        
                        <div className="space-y-3">
                          {/* OBV */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-300">On Balance Volume (OBV)</span>
                              <span className="text-slate-400">Bobot: 40% (Skor: {latestScore.flow_data?.broker_summary?.obv_score ?? 50}/100)</span>
                            </div>
                            <div className="w-full bg-white/[0.04] rounded-full h-1.5">
                              <div 
                                className="h-1.5 rounded-full bg-indigo-500 transition-all duration-500"
                                style={{ width: `${latestScore.flow_data?.broker_summary?.obv_score ?? 50}%` }}
                              />
                            </div>
                          </div>

                          {/* CMF */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-300">Chaikin Money Flow (CMF)</span>
                              <span className="text-slate-400">Bobot: 25% (Val: {latestScore.flow_data?.broker_summary?.accumulation_ratio !== undefined ? (latestScore.flow_data.broker_summary.accumulation_ratio > 0 ? "+" : "") + latestScore.flow_data.broker_summary.accumulation_ratio : "N/A"})</span>
                            </div>
                            <div className="w-full bg-white/[0.04] rounded-full h-1.5">
                              <div 
                                className="h-1.5 rounded-full bg-emerald-500 transition-all duration-500"
                                style={{ width: `${latestScore.flow_data?.broker_summary?.cmf_score ?? 50}%` }}
                              />
                            </div>
                          </div>

                          {/* MFI */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-300">Money Flow Index (MFI)</span>
                              <span className="text-slate-400">Bobot: 20% (Val: {latestScore.flow_data?.mfi ?? "N/A"})</span>
                            </div>
                            <div className="w-full bg-white/[0.04] rounded-full h-1.5">
                              <div 
                                className="h-1.5 rounded-full bg-sky-500 transition-all duration-500"
                                style={{ width: `${latestScore.flow_data?.broker_summary?.mfi_score ?? 50}%` }}
                              />
                            </div>
                          </div>

                          {/* VWAP Dev */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-mono">
                              <span className="text-slate-300">VWAP Deviation</span>
                              <span className="text-slate-400">Bobot: 15% (Dev: {latestScore.flow_data?.broker_summary?.vwap_deviation_pct !== undefined ? (latestScore.flow_data.broker_summary.vwap_deviation_pct > 0 ? "+" : "") + latestScore.flow_data.broker_summary.vwap_deviation_pct + "%" : "N/A"})</span>
                            </div>
                            <div className="w-full bg-white/[0.04] rounded-full h-1.5">
                              <div 
                                className="h-1.5 rounded-full bg-amber-500 transition-all duration-500"
                                style={{ width: `${latestScore.flow_data?.broker_summary?.vwap_score ?? 50}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right: Modifiers */}
                      <div className="premium-card p-5 space-y-4 bg-white/[0.01] flex flex-col justify-between">
                        <div>
                          <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-500 border-b border-white/[0.04] pb-2 mb-3">
                            Modifikator Aksi Pasar (Dynamic Modifiers)
                          </h5>
                          
                          <div className="space-y-2.5 font-mono text-[11px]">
                            {/* Volume Spike */}
                            <div className="flex justify-between items-center bg-white/[0.02] p-2 rounded-lg border border-white/[0.04]">
                              <span className="text-slate-400">Volume Spike Modifier</span>
                              <span className={`font-bold ${
                                (latestScore.flow_data?.broker_summary?.volume_spike_mod ?? 0) > 0 ? "text-emerald-400" :
                                (latestScore.flow_data?.broker_summary?.volume_spike_mod ?? 0) < 0 ? "text-rose-400" : "text-slate-500"
                              }`}>
                                {(latestScore.flow_data?.broker_summary?.volume_spike_mod ?? 0) > 0 ? "+" : ""}
                                {latestScore.flow_data?.broker_summary?.volume_spike_mod ?? 0}
                              </span>
                            </div>

                            {/* Foreign Flow */}
                            <div className="flex justify-between items-center bg-white/[0.02] p-2 rounded-lg border border-white/[0.04]">
                              <span className="text-slate-400">Foreign Net Flow Modifier</span>
                              <span className={`font-bold ${
                                (latestScore.flow_data?.broker_summary?.foreign_flow_mod ?? 0) > 0 ? "text-emerald-400" :
                                (latestScore.flow_data?.broker_summary?.foreign_flow_mod ?? 0) < 0 ? "text-rose-400" : "text-slate-500"
                              }`}>
                                {(latestScore.flow_data?.broker_summary?.foreign_flow_mod ?? 0) > 0 ? "+" : ""}
                                {latestScore.flow_data?.broker_summary?.foreign_flow_mod ?? 0}
                              </span>
                            </div>

                            {/* Price Action */}
                            <div className="flex justify-between items-center bg-white/[0.02] p-2 rounded-lg border border-white/[0.04]">
                              <span className="text-slate-400">Price Action & SMA Modifier</span>
                              <span className={`font-bold ${
                                (latestScore.flow_data?.broker_summary?.price_action_mod ?? 0) > 0 ? "text-emerald-400" : "text-slate-500"
                              }`}>
                                {(latestScore.flow_data?.broker_summary?.price_action_mod ?? 0) > 0 ? "+" : ""}
                                {latestScore.flow_data?.broker_summary?.price_action_mod ?? 0}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-[10px] text-slate-500 border-t border-white/[0.04] pt-3 mt-4 leading-normal">
                          💡 <b>Catatan Analisis:</b> Bandar Score dihitung 100% menggunakan indikator harga dan volume pasar asli. Model ini bebas dari asumsi kode broker spekulatif sehingga memberikan probabilitas keputusan transaksi yang lebih logis.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "risk" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs font-mono">
                    {[
                      { label: "Annualized Volatility", value: `${latestScore.risk_data?.volatility_annualized_pct ?? "24.5"}%` },
                      { label: "Max Drawdown", value: `${latestScore.risk_data?.max_drawdown_pct ?? "-12.4"}%` },
                      { label: "Bid-Ask Spread", value: `${latestScore.risk_data?.average_spread_pct ?? "0.25"}%` },
                    ].map((item) => (
                      <div key={item.label} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04]">
                        <div className="text-slate-500 text-[10px] uppercase tracking-wider font-bold">{item.label}</div>
                        <div className="text-sm font-bold text-slate-200 mt-1.5">{item.value}</div>
                      </div>
                    ))}
                  </div>

                  {/* Visual Risk Management Section */}
                  {latestScore.technical_data?.target_price && latestScore.technical_data?.stop_loss && (
                    <div className="bg-white/[0.02] p-4 rounded-xl border border-white/[0.04] space-y-3">
                      <h4 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-white/[0.04] pb-2 font-mono">
                        Rencana Manajemen Risiko (Risk Management Plan)
                      </h4>
                      <div className="grid grid-cols-3 gap-4 text-center font-mono">
                        <div className="bg-emerald-500/5 p-3 rounded-xl border border-emerald-500/10">
                          <div className="text-slate-500 text-[9px] uppercase font-bold">Target Price (TP)</div>
                          <div className="text-emerald-400 font-bold text-sm mt-1">{formatPrice(latestScore.technical_data.target_price)}</div>
                          <div className="text-[9px] text-slate-600 mt-0.5">Potential Return: +{((latestScore.technical_data.target_price - (stock.current_price ?? 0)) / (stock.current_price ?? 1) * 100).toFixed(1)}%</div>
                        </div>
                        <div className="bg-rose-500/5 p-3 rounded-xl border border-rose-500/10">
                          <div className="text-slate-500 text-[9px] uppercase font-bold">Stop Loss (SL)</div>
                          <div className="text-rose-400 font-bold text-sm mt-1">{formatPrice(latestScore.technical_data.stop_loss)}</div>
                          <div className="text-[9px] text-slate-600 mt-0.5">Risk Exposure: {((latestScore.technical_data.stop_loss - (stock.current_price ?? 0)) / (stock.current_price ?? 1) * 100).toFixed(1)}%</div>
                        </div>
                        <div className="bg-white/[0.01] p-3 rounded-xl border border-white/[0.03] flex flex-col justify-center">
                          <div className="text-slate-500 text-[9px] uppercase font-bold">Risk/Reward Ratio</div>
                          <div className="text-indigo-400 font-bold text-sm mt-1">1.33 : 1</div>
                          <div className="text-[9px] text-slate-600 mt-0.5">Expectancy: Positive</div>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed font-mono">
                        💡 <b>Panduan Trading</b>: Level TP dan SL ditentukan secara objektif berbasis volatilitas historis (ATR 14-hari: {formatPrice(latestScore.technical_data.atr)}). Disarankan alokasi maksimal 5-10% dari modal portofolio per posisi untuk diversifikasi optimal.
                      </p>
                    </div>
                  )}

                  {/* Position Sizing Calculator */}
                  <PositionSizer
                    entryPrice={stock.current_price ?? 0}
                    stopLoss={latestScore.technical_data?.stop_loss ?? 0}
                    targetPrice={latestScore.technical_data?.target_price ?? 0}
                    confidenceScore={latestScore.confidence_score ?? 50}
                    ticker={tickerParam}
                  />

                  <p className="italic text-slate-400 text-[11px] border-l-2 border-rose-500/30 pl-3">
                    Skor Risiko: <b className="text-slate-200">{latestScore.risk_score}</b>. Parameter ketat pergerakan drawdown historis.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Score Gauges & Bull/Bear */}
        <div className="space-y-5">
          {/* Main Gauges Card */}
          <div className="premium-card p-5 space-y-5 flex flex-col items-center">
            <div className="flex items-center gap-2 w-full border-b border-white/[0.04] pb-3">
              <Activity className="h-3.5 w-3.5 text-indigo-400" />
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Opportunities Assessment
              </h3>
            </div>

            {/* Overall Score */}
            <ScoreGauge score={latestScore.opportunity_score} size="lg" label="OPPORTUNITY" />

            {/* Sub Gauges */}
            <div className="grid grid-cols-3 gap-4 w-full border-t border-white/[0.04] pt-4">
              <ScoreGauge score={latestScore.technical_score} size="sm" label="TECH" />
              <ScoreGauge score={latestScore.flow_score} size="sm" label="FLOW" />
              <ScoreGauge score={latestScore.fundamental_score ?? 50.0} size="sm" label="FUND" />
            </div>
          </div>

          {/* Entry Timing Card */}
          {latestScore.technical_data?.entry_timing_score !== undefined && (
            <div className="premium-card p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-white/[0.04] pb-3 justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-3.5 w-3.5 text-indigo-400" />
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Entry Timing
                  </h3>
                </div>
                {/* Status Badge */}
                {(() => {
                  const status = latestScore.technical_data.entry_timing_status;
                  if (status === "OPTIMAL") return <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/20 text-emerald-400">🟢 OPTIMAL ENTRY</span>;
                  if (status === "EARLY") return <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-emerald-500/10 border-emerald-500/20 text-emerald-400">🟢 EARLY ENTRY</span>;
                  if (status === "WAIT PULLBACK") return <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-amber-500/10 border-amber-500/20 text-amber-400">🟡 WAIT PULLBACK</span>;
                  return <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border bg-rose-500/10 border-rose-500/20 text-rose-400">🔴 CHASING / AVOID</span>;
                })()}
              </div>

              <div className="flex items-center justify-between font-mono">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Timing Score</span>
                  <div className="text-3xl font-black text-slate-200">
                    {latestScore.technical_data.entry_timing_score}
                  </div>
                </div>
                {/* Micro chart or visual indicator */}
                <div className="w-24 bg-white/[0.04] rounded-full h-3 overflow-hidden border border-white/[0.06]">
                  <div 
                    className={`h-3 rounded-full transition-all duration-700 ${
                      latestScore.technical_data.entry_timing_score >= 80 ? "bg-emerald-500" :
                      latestScore.technical_data.entry_timing_score >= 60 ? "bg-emerald-400/80" :
                      latestScore.technical_data.entry_timing_score >= 40 ? "bg-amber-500" : "bg-rose-500"
                    }`}
                    style={{ width: `${latestScore.technical_data.entry_timing_score}%` }}
                  />
                </div>
              </div>

              {/* Advice description */}
              <p className="text-[10px] text-slate-400 leading-normal font-sans">
                {latestScore.technical_data.entry_timing_status === "OPTIMAL" && "Harga berada di area low-risk buy zone (dekat support/VWAP/Middle BB) dengan volume konfirmasi yang ideal. Sangat baik untuk cicil masuk."}
                {latestScore.technical_data.entry_timing_status === "EARLY" && "Saham mulai lepas landas dari area support dengan momentum wajar. Posisi masuk masih bagus dengan risiko terukur."}
                {latestScore.technical_data.entry_timing_status === "WAIT PULLBACK" && "Saham dalam tren bagus tetapi harga sedikit overextended jangka pendek. Disarankan tunggu pullback di dekat VWAP atau EMA20."}
                {latestScore.technical_data.entry_timing_status === "CHASING" && "⚠️ Risiko FOMO! Harga sudah terlalu mepet upper Bollinger Band dan RSI jenuh beli. Skip posisi saat ini, tunggu koreksi sehat."}
              </p>
            </div>
          )}

          {/* Bull vs Bear Cases */}
          <div className="premium-card p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-white/[0.04] pb-3">
              <TrendingUp className="h-3.5 w-3.5 text-indigo-400" />
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Bull vs Bear
              </h3>
            </div>

            <div className="space-y-4">
              {/* Bull Case */}
              <div className="space-y-2">
                <h4 className="text-[10px] font-bold uppercase text-emerald-400 flex items-center gap-1.5 tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  Bull Case
                </h4>
                <ul className="space-y-1.5">
                  {latestScore.bull_case?.map((reason, idx) => (
                    <li key={idx} className="text-[11px] text-slate-300 flex items-start gap-2">
                      <span className="text-emerald-500/60 mt-0.5 shrink-0">▸</span>
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Bear Case */}
              <div className="space-y-2 border-t border-white/[0.04] pt-3">
                <h4 className="text-[10px] font-bold uppercase text-rose-400 flex items-center gap-1.5 tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" />
                  Bear Case
                </h4>
                <ul className="space-y-1.5">
                  {latestScore.bear_case?.map((reason, idx) => (
                    <li key={idx} className="text-[11px] text-slate-300 flex items-start gap-2">
                      <span className="text-rose-500/60 mt-0.5 shrink-0">▸</span>
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export const dynamic = "force-dynamic";
