"use client";

import React from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { getScoreColor } from "@/lib/utils";
import Link from "next/link";
import { RefreshCw, Zap, PlayCircle, ChevronDown, ChevronUp, ExternalLink } from "lucide-react";

export default function IntradayPage() {
  const { data: stocks, error, mutate, isValidating } = useSWR(
    "stocks/top/intraday",
    () => api.getTopIntraday(),
    { refreshInterval: 60000 }
  );

  const [expandedStock, setExpandedStock] = React.useState<string | null>(null);
  const [activeTabs, setActiveTabs] = React.useState<Record<string, "fundamentals" | "news">>({});

  const toggleExpand = (ticker: string) => {
    setExpandedStock(expandedStock === ticker ? null : ticker);
    if (!activeTabs[ticker]) {
      setActiveTabs((prev) => ({ ...prev, [ticker]: "fundamentals" }));
    }
  };

  const setStockTab = (ticker: string, tab: "fundamentals" | "news", e: React.MouseEvent) => {
    e.stopPropagation();
    setActiveTabs((prev) => ({ ...prev, [ticker]: tab }));
  };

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
                  <th className="p-4 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-xs">
                {stocks!.map((stock) => {
                  const isLowRisk = stock.risk_score < 40;
                  const isExpanded = expandedStock === stock.ticker;
                  const activeTab = activeTabs[stock.ticker] || "fundamentals";

                  return (
                    <React.Fragment key={stock.ticker}>
                      <tr
                        onClick={() => toggleExpand(stock.ticker)}
                        className={`hover:bg-white/[0.02] transition-colors cursor-pointer ${isExpanded ? "bg-white/[0.01]" : ""}`}
                      >
                        <td className="p-4 font-mono font-bold text-indigo-400 tracking-wider" onClick={(e) => e.stopPropagation()}>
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
                        <td className="p-4 text-slate-500 text-center">
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={10} className="p-5 bg-slate-950/40 border-b border-white/[0.04]">
                            <div className="space-y-4 animate-in slide-in-from-top-2 duration-200">
                              <div className="flex items-center gap-2 border-b border-white/[0.04] pb-2 text-[10px] font-bold">
                                <button
                                  onClick={(e) => setStockTab(stock.ticker, "fundamentals", e)}
                                  className={`px-2.5 py-1 transition-all rounded ${
                                    activeTab === "fundamentals"
                                      ? "bg-indigo-500/10 text-indigo-400"
                                      : "text-slate-500 hover:text-slate-300"
                                  }`}
                                >
                                  Fundamentals
                                </button>
                                <button
                                  onClick={(e) => setStockTab(stock.ticker, "news", e)}
                                  className={`px-2.5 py-1 transition-all rounded ${
                                    activeTab === "news"
                                      ? "bg-indigo-500/10 text-indigo-400"
                                      : "text-slate-500 hover:text-slate-300"
                                  }`}
                                >
                                  Recent News
                                </button>
                              </div>

                              {activeTab === "fundamentals" && (
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs font-mono">
                                  {[
                                    { label: "P/E Ratio", value: stock.fundamental_data?.pe_ratio !== undefined ? `${stock.fundamental_data.pe_ratio.toFixed(1)}x` : "–" },
                                    { label: "P/B Ratio", value: stock.fundamental_data?.pb_ratio !== undefined ? `${stock.fundamental_data.pb_ratio.toFixed(2)}x` : "–" },
                                    { label: "ROE", value: stock.fundamental_data?.roe !== undefined ? (typeof stock.fundamental_data.roe === "number" ? `${(stock.fundamental_data.roe * 100).toFixed(1)}%` : stock.fundamental_data.roe) : "–" },
                                    { label: "DER (Debt)", value: stock.fundamental_data?.der !== undefined ? (typeof stock.fundamental_data.der === "number" ? `${stock.fundamental_data.der.toFixed(2)}x` : stock.fundamental_data.der) : "–" },
                                    { label: "Fund. Score", value: stock.latest_score?.fundamental_score !== undefined ? `${Math.round(stock.latest_score.fundamental_score)}/100` : "–" },
                                  ].map((m) => (
                                    <div key={m.label} className="p-3 bg-white/[0.01] border border-white/[0.04] rounded-xl text-[10px]">
                                      <div className="text-slate-500 font-semibold uppercase">{m.label}</div>
                                      <div className="text-xs font-bold text-slate-200 mt-1 font-mono">{m.value}</div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {activeTab === "news" && (
                                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                                  {stock.news_data?.articles && stock.news_data.articles.length > 0 ? (
                                    stock.news_data.articles.slice(0, 5).map((art: any, index: number) => {
                                      const getSentimentColor = (sent: string) => {
                                        if (sent === "BULLISH") return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
                                        if (sent === "BEARISH") return "text-rose-400 bg-rose-500/10 border-rose-500/20";
                                        return "text-slate-400 bg-white/[0.04] border-white/[0.06]";
                                      };
                                      const sourceLabel = art.source || art.publisher || "News";
                                      return (
                                        <a
                                          key={index}
                                          href={art.url || "#"}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className="block p-3 bg-white/[0.01] hover:bg-white/[0.03] border border-white/[0.04] rounded-xl transition-all space-y-1.5"
                                        >
                                          <div className="flex items-center justify-between gap-3 text-[9px]">
                                            <span className="font-semibold text-indigo-400 uppercase tracking-wider">{sourceLabel}</span>
                                            {art.sentiment && (
                                              <span className={`px-1.5 py-0.5 rounded border uppercase text-[8px] font-black ${getSentimentColor(art.sentiment)}`}>
                                                {art.sentiment}
                                              </span>
                                            )}
                                          </div>
                                          <div className="text-[11px] font-bold text-slate-300 leading-snug hover:text-indigo-300 transition-all flex items-start gap-1">
                                            {art.title}
                                            {art.url && <ExternalLink size={9} className="inline-block shrink-0 mt-0.5 text-slate-500" />}
                                          </div>
                                          {art.summary && (
                                            <div className="text-[10px] text-slate-500 leading-relaxed line-clamp-2">{art.summary}</div>
                                          )}
                                        </a>
                                      );
                                    })
                                  ) : (
                                    <div className="text-center py-6 text-slate-600 text-[10px] font-mono">
                                      Belum ada berita terbaru untuk saham ini hari ini.
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="pt-2 text-right">
                                <Link
                                  href={`/stocks/${stock.ticker.replace(".JK", "")}`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/20 rounded-lg text-[10px] font-bold transition-all"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  Lihat Analisis Lengkap
                                </Link>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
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
