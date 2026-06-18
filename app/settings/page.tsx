"use client";

import React, { useState, useEffect } from "react";
import {
  Settings, Save, RefreshCw, Key, ShieldCheck, Check, Sparkles,
  Send, BellRing, BellOff, TestTube, CheckCircle, XCircle, Loader2,
  Clock, Zap, Info
} from "lucide-react";
import { api } from "@/lib/api";

const WEIGHT_COLORS = [
  "from-indigo-500 to-sky-500",
  "from-sky-500 to-cyan-500",
  "from-violet-500 to-indigo-500",
  "from-emerald-500 to-teal-500",
  "from-amber-500 to-orange-500",
];

// ────────────────────────────────────────────────────────────
// Telegram Setup Panel
// ────────────────────────────────────────────────────────────
function TelegramPanel() {
  const [testStatus, setTestStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [testMessage, setTestMessage] = useState("");
  const [alertStatus, setAlertStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [alertMessage, setAlertMessage] = useState("");
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);

  // Cek apakah Telegram sudah dikonfigurasi (via env var check di backend)
  useEffect(() => {
    fetch("/api/alerts/test", { method: "POST" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setIsConfigured(true);
          setTestStatus("success");
          setTestMessage("Bot Telegram aktif dan terhubung.");
        } else {
          setIsConfigured(false);
        }
      })
      .catch(() => setIsConfigured(false));
  }, []);

  const handleTest = async () => {
    setTestStatus("loading");
    setTestMessage("");
    try {
      const res = await fetch("/api/alerts/test", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setTestStatus("success");
        setTestMessage("✅ Pesan test berhasil! Cek Telegram kamu.");
        setIsConfigured(true);
      } else {
        setTestStatus("error");
        setTestMessage(data.error || "Gagal mengirim pesan test.");
        setIsConfigured(false);
      }
    } catch (err: any) {
      setTestStatus("error");
      setTestMessage("Koneksi error. Pastikan server berjalan.");
    }
  };

  const handleSendDailyAlert = async () => {
    setAlertStatus("loading");
    setAlertMessage("");
    try {
      const res = await fetch("/api/alerts/daily", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setAlertStatus("success");
        setAlertMessage(
          `✅ Morning briefing + ${data.detail_cards} kartu detail dikirim! (${data.total_top_picks} top picks)`
        );
      } else {
        setAlertStatus("error");
        setAlertMessage(data.message || data.error || "Gagal mengirim alert.");
      }
    } catch (err: any) {
      setAlertStatus("error");
      setAlertMessage("Error: " + err.message);
    }
  };

  const statusIcon = (status: typeof testStatus) => {
    if (status === "loading") return <Loader2 size={14} className="animate-spin text-indigo-400" />;
    if (status === "success") return <CheckCircle size={14} className="text-emerald-400" />;
    if (status === "error")   return <XCircle size={14} className="text-rose-400" />;
    return null;
  };

  return (
    <div className="premium-card p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-4">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-sky-500/10">
            <Send size={14} className="text-sky-400" />
          </div>
          <div>
            <h2 className="text-sm font-bold tracking-wide text-slate-100">Telegram Alerts</h2>
            <p className="text-[10px] text-slate-500 mt-0.5">Notifikasi otomatis ke bot Telegram kamu</p>
          </div>
        </div>
        <div className={`flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full border ${
          isConfigured === true
            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
            : isConfigured === false
            ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
            : "bg-white/[0.03] text-slate-500 border-white/[0.06]"
        }`}>
          {isConfigured === true ? <><BellRing size={10} /> Aktif</> :
           isConfigured === false ? <><BellOff size={10} /> Belum Setup</> :
           <Loader2 size={10} className="animate-spin" />}
        </div>
      </div>

      {/* Setup Guide */}
      {isConfigured === false && (
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
            <Info size={13} /> Cara Setup Telegram Bot (5 Menit)
          </div>
          <ol className="space-y-2 text-[11px] text-slate-400 list-decimal list-inside leading-relaxed">
            <li>Buka Telegram, cari <code className="text-sky-400 bg-sky-500/10 px-1 rounded">@BotFather</code></li>
            <li>Kirim <code className="text-sky-400 bg-sky-500/10 px-1 rounded">/newbot</code> → ikuti instruksi → salin <strong className="text-slate-300">BOT TOKEN</strong></li>
            <li>Start bot kamu, lalu cari <code className="text-sky-400 bg-sky-500/10 px-1 rounded">@userinfobot</code> → kirim pesan → salin <strong className="text-slate-300">CHAT ID</strong> kamu</li>
            <li>Buka file <code className="text-sky-400 bg-sky-500/10 px-1 rounded">.env.local</code> di root project, isi:</li>
          </ol>
          <div className="bg-black/40 border border-white/[0.06] rounded-lg p-3 font-mono text-[10px] text-slate-300 space-y-0.5">
            <div><span className="text-indigo-400">TELEGRAM_BOT_TOKEN</span>=<span className="text-emerald-400">123456:ABC-DEFxxxxxxxx</span></div>
            <div><span className="text-indigo-400">TELEGRAM_CHAT_ID</span>=<span className="text-emerald-400">-100123456789</span></div>
          </div>
          <p className="text-[10px] text-slate-500">Setelah isi .env.local, restart server dev (<code className="text-slate-400">npm run dev</code>)</p>
        </div>
      )}

      {/* Test Connection */}
      <div className="space-y-3">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Test Koneksi</h3>
        <div className="flex items-center gap-3">
          <button
            onClick={handleTest}
            disabled={testStatus === "loading"}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20 transition-all active:scale-95 disabled:opacity-50"
          >
            {testStatus === "loading"
              ? <><Loader2 size={12} className="animate-spin" /> Mengirim...</>
              : <><TestTube size={12} /> Kirim Test Message</>
            }
          </button>
          {statusIcon(testStatus)}
        </div>
        {testMessage && (
          <p className={`text-[11px] ${testStatus === "success" ? "text-emerald-400" : "text-rose-400"}`}>
            {testMessage}
          </p>
        )}
      </div>

      {/* Manual Daily Briefing */}
      <div className="space-y-3 border-t border-white/[0.04] pt-5">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Kirim Alert Manual</h3>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Kirim morning briefing + kartu detail top 3 saham sekarang ke Telegram.
          Pastikan sudah menjalankan <strong className="text-slate-300">Scanner</strong> hari ini terlebih dahulu.
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSendDailyAlert}
            disabled={alertStatus === "loading" || isConfigured === false}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white shadow-lg shadow-indigo-500/10 transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {alertStatus === "loading"
              ? <><Loader2 size={12} className="animate-spin" /> Mengirim...</>
              : <><Send size={12} /> Kirim Morning Briefing Sekarang</>
            }
          </button>
          {statusIcon(alertStatus)}
        </div>
        {alertMessage && (
          <p className={`text-[11px] ${alertStatus === "success" ? "text-emerald-400" : "text-rose-400"}`}>
            {alertMessage}
          </p>
        )}
      </div>

      {/* Automation Schedule Info */}
      <div className="border-t border-white/[0.04] pt-5 space-y-3">
        <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
          <Clock size={10} className="text-indigo-400" /> Jadwal Otomatis
        </h3>
        <div className="space-y-2">
          {[
            { time: "07:30 WIB", label: "Morning Briefing", desc: "Top picks sebelum pasar buka", icon: "🌅" },
            { time: "09:15 WIB", label: "Sinyal Kuat", desc: "Alert saham score ≥ 80 setelah open", icon: "🚨" },
            { time: "15:30 WIB", label: "End of Day", desc: "Ringkasan pergerakan top picks", icon: "📊" },
          ].map(({ time, label, desc, icon }) => (
            <div key={time} className="flex items-center gap-3 p-3 bg-white/[0.02] rounded-xl border border-white/[0.04] text-xs">
              <span className="text-base">{icon}</span>
              <div className="flex-1">
                <div className="font-semibold text-slate-200">{label}</div>
                <div className="text-[10px] text-slate-500 mt-0.5">{desc}</div>
              </div>
              <span className="font-mono text-[10px] text-indigo-400 bg-indigo-500/10 px-2 py-1 rounded-lg border border-indigo-500/20">
                {time}
              </span>
            </div>
          ))}
        </div>

        {/* Cron setup note */}
        <div className="bg-white/[0.02] rounded-xl border border-white/[0.06] p-4 space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">
            <Zap size={10} className="text-amber-400" /> Setup Cron Otomatis
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            Untuk otomasi penuh, tambahkan cron job berikut di server / Vercel Cron:
          </p>
          <div className="bg-black/40 border border-white/[0.06] rounded-lg p-3 font-mono text-[10px] text-slate-300 space-y-1.5">
            <div className="text-slate-500"># vercel.json atau crontab</div>
            <div><span className="text-emerald-400">30 7 * * 1-5</span>  <span className="text-sky-400">POST /api/scanner/run</span></div>
            <div><span className="text-emerald-400">30 7 * * 1-5</span>  <span className="text-sky-400">POST /api/alerts/daily</span></div>
          </div>
          <p className="text-[10px] text-slate-500">
            Atau gunakan file <code className="text-slate-400">scripts/daily-alert.js</code> dengan Windows Task Scheduler.
          </p>
        </div>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Main Settings Page
// ────────────────────────────────────────────────────────────
export default function SettingsPage() {
  const [weights, setWeights] = useState({
    flow: 35,
    technical: 25,
    news: 20,
    fundamental: 10,
    market: 10
  });

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("scoring_weights");
    if (saved) {
      try { setWeights(JSON.parse(saved)); } catch (_) {}
    }
  }, []);

  const totalWeight = weights.flow + weights.technical + weights.news + weights.fundamental + weights.market;

  const handleWeightChange = (key: keyof typeof weights, value: number) => {
    setWeights((prev) => ({ ...prev, [key]: value }));
    setSaveSuccess(false);
  };

  const handleSave = () => {
    if (totalWeight !== 100) {
      alert("Error: Total weights must sum up to exactly 100%!");
      return;
    }
    localStorage.setItem("scoring_weights", JSON.stringify(weights));
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleReset = () => {
    const defaults = { flow: 35, technical: 25, news: 20, fundamental: 10, market: 10 };
    setWeights(defaults);
    localStorage.setItem("scoring_weights", JSON.stringify(defaults));
  };

  const handleOptimize = async () => {
    try {
      setIsOptimizing(true);
      const res = await api.optimizeWeights();
      if (res && res.weights) {
        setWeights(res.weights);
        localStorage.setItem("scoring_weights", JSON.stringify(res.weights));
        alert(`Optimasi Sukses! Win Rate historis ${res.winRate}%. Bobot baru telah disimpan.`);
      }
    } catch (err: any) {
      alert("Gagal mengoptimasi bobot: " + (err.message || err));
    } finally {
      setIsOptimizing(false);
    }
  };

  const weightFields = [
    { key: "flow"        as const, label: "Flow Analyst",        sublabel: "Volume / Foreign Flow",  color: WEIGHT_COLORS[0] },
    { key: "technical"   as const, label: "Technical Analyst",   sublabel: "Indicators & Patterns",  color: WEIGHT_COLORS[1] },
    { key: "news"        as const, label: "News Analyst",        sublabel: "Sentiment / Catalysts",  color: WEIGHT_COLORS[2] },
    { key: "fundamental" as const, label: "Fundamental Analyst", sublabel: "ROE / Profit Growth",    color: WEIGHT_COLORS[3] },
    { key: "market"      as const, label: "Market Regime Factor",sublabel: "IHSG Trend / Macro",     color: WEIGHT_COLORS[4] },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Title Header */}
      <div className="border-b border-white/[0.04] pb-4">
        <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
          <Settings className="h-5 w-5 text-indigo-400" />
          Settings & Configuration
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Kustomisasi bobot scoring, notifikasi Telegram, dan konfigurasi sistem.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Weights config */}
        <div className="lg:col-span-2 space-y-6">
          {/* Scoring Weights */}
          <div className="premium-card p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-white/[0.04] pb-4">
              <h2 className="text-sm font-bold tracking-wide text-slate-100">
                Opportunity Score Formula
              </h2>
              <div className="flex items-center gap-4">
                <button
                  onClick={handleOptimize}
                  disabled={isOptimizing}
                  className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-indigo-400 hover:text-indigo-300 disabled:text-slate-600 uppercase transition-colors"
                >
                  <Sparkles size={10} className={isOptimizing ? "animate-spin" : ""} />
                  {isOptimizing ? "Optimizing..." : "Auto-Optimize"}
                </button>
                <button
                  onClick={handleReset}
                  className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-500 hover:text-indigo-400 uppercase transition-colors"
                >
                  <RefreshCw size={10} /> Reset
                </button>
              </div>
            </div>

            <div className="space-y-6">
              {weightFields.map(({ key, label, sublabel, color }) => (
                <div key={key} className="space-y-2.5">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-xs font-semibold text-slate-200">{label}</span>
                      <div className="text-[10px] text-slate-500 mt-0.5">{sublabel}</div>
                    </div>
                    <span className={`text-sm font-bold font-mono bg-gradient-to-r ${color} bg-clip-text text-transparent`}>
                      {weights[key]}%
                    </span>
                  </div>
                  <div className="relative">
                    <div className="h-1.5 bg-white/[0.04] rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${color} rounded-full transition-all duration-300`}
                        style={{ width: `${weights[key]}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={weights[key]}
                      onChange={(e) => handleWeightChange(key, parseInt(e.target.value))}
                      className="absolute inset-0 w-full opacity-0 cursor-pointer h-1.5"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.04] pt-5">
              <div className="text-xs space-y-0.5">
                <div className="text-slate-500">Total Allocation</div>
                <div className={`font-mono font-black text-base ${totalWeight === 100 ? "text-emerald-400" : "text-rose-400"}`}>
                  {totalWeight}% / 100%
                </div>
              </div>
              <button
                onClick={handleSave}
                disabled={totalWeight !== 100}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold tracking-wider uppercase transition-all active:scale-95 ${
                  totalWeight !== 100
                    ? "bg-white/[0.02] text-slate-600 border border-white/[0.04] cursor-not-allowed"
                    : saveSuccess
                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/20"
                    : "bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white shadow-lg shadow-indigo-500/10"
                }`}
              >
                {saveSuccess ? <><Check size={13} />Saved!</> : <><Save size={13} />Save Weights</>}
              </button>
            </div>
          </div>

          {/* Telegram Panel — full width on left column */}
          <TelegramPanel />
        </div>

        {/* Right: API Status */}
        <div className="space-y-4">
          <div className="premium-card p-5 space-y-4">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 border-b border-white/[0.04] pb-3 flex items-center gap-2">
              <Key size={12} className="text-indigo-400" /> API Credentials
            </h3>
            <div className="space-y-3">
              {[
                { label: "Gemini LLM Key",    sub: "Google Gemini 1.5 Pro", active: true },
                { label: "Yahoo Finance API",  sub: "Real-time market data", active: true },
                { label: "IDX Foreign Flow",   sub: "idx.co.id scraper",      active: true },
                { label: "Supabase Database",  sub: "Persistence & history",  active: true },
              ].map(({ label, sub, active }) => (
                <div key={label} className="flex items-center justify-between p-3 bg-white/[0.02] rounded-xl border border-white/[0.04] text-xs">
                  <div>
                    <div className="font-semibold text-slate-300">{label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>
                  </div>
                  <span className={`flex items-center gap-1 font-bold font-mono text-[10px] ${active ? "text-emerald-400" : "text-rose-400"}`}>
                    {active ? <><ShieldCheck size={12} /> Active</> : <>✗ Inactive</>}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="premium-card p-4 space-y-2 border-indigo-500/10">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">About Scoring</h3>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Setiap bobot mempengaruhi kalkulasi skor peluang. Pastikan total alokasi tepat 100% sebelum menyimpan.
              Gunakan <strong className="text-indigo-400">Auto-Optimize</strong> untuk menemukan bobot terbaik dari data historis.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export const dynamic = "force-dynamic";
