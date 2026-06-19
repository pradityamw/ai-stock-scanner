"use client";

import React, { useState } from "react";
import { SectorData } from "@/lib/types";
import { X, ChevronDown, ChevronUp, ExternalLink, Loader2 } from "lucide-react";

interface SectorHeatmapProps {
  sectors: SectorData[];
}

export function SectorHeatmap({ sectors }: SectorHeatmapProps) {
  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const [stocks, setStocks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedStock, setExpandedStock] = useState<string | null>(null);
  const [activeTabs, setActiveTabs] = useState<Record<string, "fundamentals" | "news">>({});

  const handleSectorClick = async (sectorName: string) => {
    console.log("handleSectorClick triggered for:", sectorName);
    // Temp debug alert
    if (typeof window !== "undefined") {
      window.alert("Clicked sector: " + sectorName);
    }
    
    setSelectedSector(sectorName);
    setIsLoading(true);
    setStocks([]);
    setExpandedStock(null);
    try {
      const encodedSector = encodeURIComponent(sectorName);
      console.log("Fetching sector URL:", `/api/market/sectors/${encodedSector}`);
      const res = await fetch(`/api/market/sectors/${encodedSector}`);
      if (!res.ok) throw new Error("Failed to fetch sector stocks: status " + res.status);
      const data = await res.json();
      console.log("Sector stocks data received:", data);
      setStocks(data || []);
      // Initialize tabs for each stock
      const initialTabs: Record<string, "fundamentals" | "news"> = {};
      (data || []).forEach((s: any) => {
        initialTabs[s.ticker] = "fundamentals";
      });
      setActiveTabs(initialTabs);
    } catch (err: any) {
      console.error("Failed to fetch sector stocks:", err);
      if (typeof window !== "undefined") {
        window.alert("Error fetching sector: " + err.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const toggleExpand = (ticker: string) => {
    setExpandedStock(expandedStock === ticker ? null : ticker);
  };

  const setStockTab = (ticker: string, tab: "fundamentals" | "news") => {
    setActiveTabs(prev => ({ ...prev, [ticker]: tab }));
  };

  const getIntensityClass = (val: number) => {
    if (val >= 2.0) return "bg-emerald-950/60 border-emerald-500/30 text-emerald-400 hover:border-emerald-400/50";
    if (val >= 0.5) return "bg-emerald-950/30 border-emerald-600/20 text-emerald-300 hover:border-emerald-300/40";
    if (val > 0.0)  return "bg-emerald-950/15 border-emerald-700/15 text-emerald-200 hover:border-emerald-200/30";
    if (val <= -2.0) return "bg-rose-950/60 border-rose-500/30 text-rose-400 hover:border-rose-400/50";
    if (val <= -0.5) return "bg-rose-950/30 border-rose-600/20 text-rose-300 hover:border-rose-300/40";
    if (val < 0.0)  return "bg-rose-950/15 border-rose-700/15 text-rose-200 hover:border-rose-200/30";
    return "bg-white/[0.02] border-white/[0.04] text-slate-400 hover:border-white/10";
  };

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {sectors.map((sec) => {
          const isPositive = sec.return_1m_pct >= 0;
          return (
            <div
              key={sec.sector}
              onClick={() => handleSectorClick(sec.sector)}
              className={`p-3.5 border rounded-2xl cursor-pointer transition-all duration-300 hover:scale-[1.02] flex flex-col justify-between h-[4.5rem] ${getIntensityClass(
                sec.return_1m_pct
              )}`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider truncate opacity-80">
                {sec.sector}
              </div>
              <div className="flex items-baseline justify-between mt-2">
                <span className="text-[9px] text-slate-500 font-semibold">
                  {sec.stocks_count} Tickers
                </span>
                <span className="font-mono text-sm font-black">
                  {isPositive ? "+" : ""}
                  {sec.return_1m_pct.toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {selectedSector && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-4xl max-h-[85vh] bg-slate-900/90 border border-white/[0.08] rounded-3xl overflow-hidden flex flex-col shadow-2xl shadow-indigo-950/20">
            {/* Header */}
            <div className="flex items-center justify-between p-5 border-b border-white/[0.06] bg-slate-950/40">
              <div>
                <h3 className="text-sm font-black text-slate-100 uppercase tracking-widest flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"></span>
                  Sektor: {selectedSector}
                </h3>
                <p className="text-[10px] text-slate-500 font-mono mt-0.5">Daftar konstituen &amp; rangkuman analisis AI Agent</p>
              </div>
              <button
                onClick={() => setSelectedSector(null)}
                className="p-1.5 hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 rounded-xl transition-all active:scale-90 border border-transparent hover:border-white/[0.06]"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-20 space-y-3">
                  <Loader2 className="h-8 w-8 text-indigo-400 animate-spin" />
                  <p className="text-xs text-slate-500 font-mono">Menghubungkan ke database &amp; mengambil data analis...</p>
                </div>
              ) : stocks.length === 0 ? (
                <div className="text-center py-16 text-slate-500 text-xs font-mono">
                  Tidak ada data saham untuk sektor ini di database.
                </div>
              ) : (
                <div className="space-y-3">
                  {stocks.map((stock) => {
                    const isExpanded = expandedStock === stock.ticker;
                    const activeTab = activeTabs[stock.ticker] || "fundamentals";
                    const score = stock.latest_score?.opportunity_score;
                    const classification = stock.latest_score?.classification || "NEUTRAL";
                    
                    const getClassificationColor = (cls: string) => {
                      if (cls === "LONGTERM") return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
                      if (cls === "SWING") return "text-cyan-400 bg-cyan-500/10 border-cyan-500/20";
                      if (cls === "INTRADAY") return "text-rose-400 bg-rose-500/10 border-rose-500/20";
                      if (cls === "AVOID") return "text-rose-400 bg-rose-500/10 border-rose-500/20";
                      return "text-slate-400 bg-white/[0.04] border-white/[0.06]";
                    };

                    const formattedPrice = stock.price > 0 ? `Rp ${stock.price.toLocaleString("id-ID")}` : "Rp –";

                    return (
                      <div
                        key={stock.ticker}
                        className={`border rounded-2xl overflow-hidden transition-all duration-300 ${
                          isExpanded
                            ? "bg-white/[0.02] border-indigo-500/20 shadow-md shadow-indigo-500/5"
                            : "bg-white/[0.01] border-white/[0.04] hover:bg-white/[0.02] hover:border-white/[0.08]"
                        }`}
                      >
                        {/* Summary Header of Stock Item */}
                        <div
                          onClick={() => toggleExpand(stock.ticker)}
                          className="flex flex-wrap items-center justify-between gap-4 p-4 cursor-pointer select-none"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-950/50 flex items-center justify-center border border-white/[0.04] font-bold text-slate-200 font-mono text-xs shadow-inner">
                              {stock.ticker.replace(".JK", "")}
                            </div>
                            <div>
                              <div className="text-xs font-bold text-slate-200">{stock.name}</div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">{stock.sector}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-5">
                            {/* Current Price */}
                            <div className="text-right">
                              <div className="text-xs font-black font-mono text-slate-300">{formattedPrice}</div>
                              <div className="text-[9px] text-slate-500 font-mono uppercase mt-0.5">Last Price</div>
                            </div>

                            {/* Opportunity Score */}
                            {score !== undefined ? (
                              <div className="text-center">
                                <div className="text-xs font-black font-mono text-indigo-400">{score.toFixed(1)}/100</div>
                                <div className="text-[9px] text-slate-500 font-mono uppercase mt-0.5">Score</div>
                              </div>
                            ) : (
                              <div className="text-center">
                                <div className="text-xs font-black font-mono text-slate-500">–</div>
                                <div className="text-[9px] text-slate-500 font-mono uppercase mt-0.5">Score</div>
                              </div>
                            )}

                            {/* Classification Badge */}
                            <span className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-wider rounded-lg border ${getClassificationColor(classification)}`}>
                              {classification}
                            </span>

                            {/* Toggle Indicator */}
                            <div className="text-slate-500">
                              {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            </div>
                          </div>
                        </div>

                        {/* Expandable Detailed Data */}
                        {isExpanded && (
                          <div className="border-t border-white/[0.04] bg-slate-950/20 p-4 space-y-4 animate-in slide-in-from-top-2 duration-200">
                            {/* Tabs Switch */}
                            <div className="flex items-center gap-2 border-b border-white/[0.04] pb-2 text-[10px] font-bold">
                              <button
                                onClick={() => setStockTab(stock.ticker, "fundamentals")}
                                className={`px-3 py-1.5 rounded-lg border transition-all ${
                                  activeTab === "fundamentals"
                                    ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                                    : "bg-transparent border-transparent text-slate-400 hover:text-slate-200"
                                }`}
                              >
                                Rincian Fundamental
                              </button>
                              <button
                                onClick={() => setStockTab(stock.ticker, "news")}
                                className={`px-3 py-1.5 rounded-lg border transition-all ${
                                  activeTab === "news"
                                    ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                                    : "bg-transparent border-transparent text-slate-400 hover:text-slate-200"
                                }`}
                              >
                                Berita Terkait
                              </button>
                              <div className="flex-1 text-right">
                                <a
                                  href={`/stocks/${stock.ticker.replace(".JK", "").toLowerCase()}`}
                                  className="inline-flex items-center gap-1 text-[9px] text-indigo-400 hover:text-indigo-300 transition-all font-mono uppercase"
                                >
                                  Analisis Lengkap <ExternalLink size={10} />
                                </a>
                              </div>
                            </div>

                            {/* Tab Content 1: Fundamentals */}
                            {activeTab === "fundamentals" && (
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                {[
                                  { label: "PE Ratio", value: stock.fundamental_data?.pe_ratio !== undefined ? `${stock.fundamental_data.pe_ratio}x` : "–" },
                                  { label: "PB Ratio", value: stock.fundamental_data?.pb_ratio !== undefined ? `${stock.fundamental_data.pb_ratio}x` : "–" },
                                  { label: "ROE", value: stock.fundamental_data?.roe !== undefined ? `${parseFloat(stock.fundamental_data.roe).toFixed(2)}%` : "–" },
                                  { label: "DER", value: stock.fundamental_data?.der !== undefined ? `${parseFloat(stock.fundamental_data.der).toFixed(2)}x` : "–" },
                                  { label: "Rev. Growth", value: stock.fundamental_data?.revenue_growth !== undefined ? `${parseFloat(stock.fundamental_data.revenue_growth).toFixed(2)}%` : "–" },
                                  { label: "Profit Growth", value: stock.fundamental_data?.profit_growth !== undefined ? `${parseFloat(stock.fundamental_data.profit_growth).toFixed(2)}%` : "–" },
                                  { label: "Market Cap", value: stock.market_cap > 0 ? `Rp ${(stock.market_cap / 1e12).toFixed(2)} T` : "–" },
                                  { label: "Fund. Score", value: stock.latest_score?.fundamental_score !== undefined ? `${Math.round(stock.latest_score.fundamental_score)}/100` : "–" },
                                ].map((m) => (
                                  <div key={m.label} className="p-3 bg-white/[0.01] border border-white/[0.04] rounded-xl text-[10px]">
                                    <div className="text-slate-500 font-semibold uppercase">{m.label}</div>
                                    <div className="text-xs font-bold text-slate-200 mt-1 font-mono">{m.value}</div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Tab Content 2: News */}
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
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-white/[0.06] bg-slate-950/40 text-[9px] text-slate-500 flex justify-between font-mono">
              <span>Klik pada saham untuk membuka rincian fundamental &amp; berita harian.</span>
              <span>Total: {stocks.length} Saham</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default SectorHeatmap;
