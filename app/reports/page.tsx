"use client";

import React, { useState } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { formatPrice, getScoreColor, getClassificationBadgeColor } from "@/lib/utils";
import { FileText, Download, RefreshCw, Send, CheckCircle, Sparkles } from "lucide-react";

export default function ReportsPage() {
  const [reportType, setReportType] = useState<"PRE_MARKET" | "POST_MARKET">("PRE_MARKET");
  const [reportDate, setReportDate] = useState(new Date().toISOString().split("T")[0]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [reportContent, setReportContent] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const { data: reports, mutate } = useSWR("reports", () => api.getReports());

  const activeReport = reports?.find(
    (rep) => rep.report_type === reportType && rep.date === reportDate
  );

  const handleManualGenerate = async () => {
    setIsGenerating(true);
    setErrorMsg("");
    try {
      const res = await api.generateReport(reportType);
      // API returns { message, report } — use res.report
      setReportContent(res.report || res.content || res);
      await mutate();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Gagal menghasilkan laporan. Pastikan scan sudah dijalankan terlebih dahulu di halaman utama.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const currentReport = activeReport?.content || reportContent;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Title Header */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-4">
        <div>
          <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
            <FileText className="h-5 w-5 text-indigo-400" />
            Daily Analysis Reports
          </h1>
          <p className="text-xs text-slate-500 mt-1">Laporan pra-pembukaan (08:00 WIB) dan pasca-penutupan (16:30 WIB) hasil kompilasi AI.</p>
        </div>
        <button
          onClick={handlePrint}
          disabled={!currentReport}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.02] hover:bg-white/[0.06] text-slate-300 border border-white/[0.04] rounded-xl text-xs font-bold tracking-wider uppercase active:scale-95 disabled:opacity-50 transition-all"
        >
          <Download size={13} />
          Print/PDF
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Control Panel */}
        <div className="space-y-4">
          <div className="premium-card p-4 space-y-4">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Report Selector</h3>

            {/* Toggle Report Type */}
            <div className="grid grid-cols-2 bg-white/[0.02] p-0.5 rounded-xl border border-white/[0.04] gap-1">
              <button
                onClick={() => setReportType("PRE_MARKET")}
                className={`py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                  reportType === "PRE_MARKET"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/20"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Pre-Market
              </button>
              <button
                onClick={() => setReportType("POST_MARKET")}
                className={`py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${
                  reportType === "POST_MARKET"
                    ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/20"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                Post-Market
              </button>
            </div>

            {/* Date Input */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Report Date</label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => {
                  setReportDate(e.target.value);
                  setReportContent(null);
                }}
                className="premium-input text-xs py-2 w-full"
              />
            </div>

            {/* Generate Button */}
            {!currentReport && (
              <button
                onClick={handleManualGenerate}
                disabled={isGenerating}
                className="w-full flex items-center justify-center gap-1.5 py-2 bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 disabled:from-white/[0.02] disabled:to-white/[0.02] text-white disabled:text-slate-600 rounded-xl text-xs font-bold tracking-wider uppercase active:scale-95 transition-all shadow-lg shadow-indigo-500/10"
              >
                {isGenerating ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Send size={13} />
                    Generate Report
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Right Report Content Viewer */}
        <div className="lg:col-span-3">
          {errorMsg && (
            <div className="mb-4 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-3 rounded-xl">
              {errorMsg}
            </div>
          )}

          {currentReport ? (
            <div id="report-print-area" className="premium-card p-6 space-y-6">
              {/* Header */}
              <div className="border-b border-white/[0.04] pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wider">
                      {reportType === "PRE_MARKET" ? "Pre-Market Report" : "Post-Market Report"}
                    </span>
                    {activeReport?.telegram_sent && (
                      <span className="flex items-center gap-1 text-[10px] text-emerald-400 font-bold font-mono">
                        <CheckCircle size={10} /> Telegram Sent
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold tracking-wide text-slate-100 mt-2">
                    AI Stock Hunter Daily Broadcast
                  </h2>
                  <p className="text-xs text-slate-500 font-mono mt-1">Generated on {reportDate} · BEI (IDX)</p>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">IHSG INDEX</span>
                  <div className="font-mono text-xl font-bold text-slate-200 mt-1">
                    {currentReport.ihsg?.current?.toLocaleString("id-ID") ?? "7,250.0"}
                  </div>
                  <div className={`text-xs font-bold font-mono mt-0.5 ${
                    (currentReport.ihsg?.change_pct ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}>
                    {currentReport.ihsg?.change_pct?.toFixed(2) ?? "0.00"}%
                  </div>
                </div>
              </div>

              {/* Market Summary */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Market Sentiment Summary</h3>
                </div>
                <p className="text-xs text-slate-300 italic border-l-2 border-indigo-500/40 pl-3 leading-relaxed bg-indigo-500/5 py-2 rounded-r-lg">
                  &ldquo;{currentReport.market_summary}&rdquo;
                </p>
              </div>

              {/* Top Candidates (Pre-Market) */}
              {reportType === "PRE_MARKET" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {/* Intraday */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-rose-400 border-b border-rose-500/15 pb-2">
                      🔥 Top Intraday
                    </h4>
                    <ul className="space-y-2">
                      {currentReport.intraday?.map((st: any) => (
                        <li key={st.ticker} className="bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.04] text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-indigo-400">{st.ticker.replace(".JK", "")}</span>
                            <span className={`font-mono font-bold px-1.5 rounded text-[10px] border ${getScoreColor(st.opportunity_score)}`}>
                              {st.opportunity_score.toFixed(0)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1 truncate">{st.name}</div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Swing */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-sky-400 border-b border-sky-500/15 pb-2">
                      📈 Top Swing
                    </h4>
                    <ul className="space-y-2">
                      {currentReport.swing?.map((st: any) => (
                        <li key={st.ticker} className="bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.04] text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-indigo-400">{st.ticker.replace(".JK", "")}</span>
                            <span className={`font-mono font-bold px-1.5 rounded text-[10px] border ${getScoreColor(st.opportunity_score)}`}>
                              {st.opportunity_score.toFixed(0)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1 truncate">{st.name}</div>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Longterm */}
                  <div className="space-y-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 border-b border-emerald-500/15 pb-2">
                      💎 Top Long-Term
                    </h4>
                    <ul className="space-y-2">
                      {currentReport.longterm?.map((st: any) => (
                        <li key={st.ticker} className="bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.04] text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-indigo-400">{st.ticker.replace(".JK", "")}</span>
                            <span className={`font-mono font-bold px-1.5 rounded text-[10px] border ${getScoreColor(st.opportunity_score)}`}>
                              {st.opportunity_score.toFixed(0)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1 truncate">{st.name}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {/* Best Opportunities (Post-Market) */}
              {reportType === "POST_MARKET" && (
                <div className="space-y-3">
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-400 border-b border-white/[0.04] pb-2">
                    Best Opportunities of the Session
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {currentReport.best_opportunities?.map((st: any) => (
                      <div key={st.ticker} className="bg-white/[0.02] p-3 rounded-xl border border-white/[0.04] text-xs flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-indigo-400">{st.ticker.replace(".JK", "")}</span>
                            <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border ${getClassificationBadgeColor(st.classification)}`}>
                              {st.classification}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-1">{st.name}</div>
                        </div>
                        <span className={`font-mono font-bold px-2.5 py-1 rounded-lg text-xs border ${getScoreColor(st.opportunity_score)}`}>
                          {st.opportunity_score.toFixed(0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="premium-card p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto">
                <FileText className="h-6 w-6 text-indigo-400" />
              </div>
              <div>
                <p className="text-slate-300 font-semibold text-sm">Belum ada laporan untuk tanggal ini</p>
                <p className="text-slate-500 font-mono text-xs mt-2 leading-relaxed max-w-sm mx-auto">
                  Klik <span className="text-indigo-400 font-bold">&ldquo;Generate Report&rdquo;</span> untuk membuat laporan.
                  Jika scan belum pernah dijalankan, kunjungi halaman utama dan tekan tombol <span className="text-sky-400 font-bold">Scan</span> terlebih dahulu.
                </p>
              </div>
              {!currentReport && (
                <button
                  onClick={handleManualGenerate}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold tracking-wider uppercase active:scale-95 transition-all shadow-lg shadow-indigo-500/20"
                >
                  {isGenerating ? <><RefreshCw size={13} className="animate-spin" /> Generating...</> : <><Send size={13} /> Generate Report</>}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export const dynamic = "force-dynamic";
