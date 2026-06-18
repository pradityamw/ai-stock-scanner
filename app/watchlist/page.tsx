"use client";

import React, { useState } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { formatPrice, getScoreColor, getClassificationBadgeColor } from "@/lib/utils";
import { BookMarked, Plus, Trash, Search, PlusCircle, AlertCircle, RefreshCw } from "lucide-react";
import Link from "next/link";

export default function WatchlistPage() {
  const [newWatchlistName, setNewWatchlistName] = useState("");
  const [tickerToAdd, setTickerToAdd] = useState("");
  const [activeWatchlistId, setActiveWatchlistId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const { data: watchlists, mutate, isValidating } = useSWR("watchlists", () => api.getWatchlists());
  const isLoading = !watchlists && isValidating;

  // Set first watchlist as active when data arrives
  React.useEffect(() => {
    if (watchlists && watchlists.length > 0 && activeWatchlistId === null) {
      setActiveWatchlistId(watchlists[0].id);
    }
  }, [watchlists, activeWatchlistId]);

  const activeWatchlist = watchlists?.find((wl) => wl.id === activeWatchlistId);

  const handleCreateWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWatchlistName.trim()) return;
    try {
      const created = await api.createWatchlist(newWatchlistName.trim());
      setNewWatchlistName("");
      await mutate();
      setActiveWatchlistId(created.id);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteWatchlist = async (id: number) => {
    if (!confirm("Are you sure you want to delete this watchlist?")) return;
    try {
      await api.deleteWatchlist(id);
      setActiveWatchlistId(null);
      await mutate();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!activeWatchlistId || !tickerToAdd.trim()) return;

    let cleanTicker = tickerToAdd.trim().toUpperCase();
    if (!cleanTicker.endsWith(".JK")) {
      cleanTicker += ".JK";
    }

    try {
      await api.addStockToWatchlist(activeWatchlistId, cleanTicker);
      setTickerToAdd("");
      await mutate();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.response?.data?.detail || "Failed to add ticker. Make sure it is a valid BEI stock.");
    }
  };

  const handleRemoveStock = async (ticker: string) => {
    if (!activeWatchlistId) return;
    try {
      await api.removeStockFromWatchlist(activeWatchlistId, ticker);
      await mutate();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-1 py-2">
      {/* Title Header */}
      <div className="border-b border-white/[0.04] pb-4 flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold tracking-wide text-slate-100 flex items-center gap-2">
            <BookMarked className="h-5 w-5 text-indigo-400" />
            Stock Watchlists
          </h1>
          <p className="text-xs text-slate-500 mt-1">Kelola daftar pantau kustom untuk melacak saham favorit Anda secara instan.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar Left: Watchlists list */}
        <div className="space-y-4">
          <div className="premium-card p-4 space-y-4">
            <h3 className="text-[10px] font-bold uppercase tracking-widest text-slate-500">My Playlists</h3>
            
            <div className="space-y-1">
              {watchlists?.map((wl) => (
                <div
                  key={wl.id}
                  onClick={() => setActiveWatchlistId(wl.id)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                    activeWatchlistId === wl.id
                      ? "bg-white/[0.06] text-white border border-white/[0.04]"
                      : "text-slate-400 hover:bg-white/[0.02] hover:text-slate-200"
                  }`}
                >
                  <span className="truncate">{wl.name}</span>
                  {watchlists.length > 1 && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteWatchlist(wl.id);
                      }}
                      className="p-1 rounded-lg hover:bg-white/[0.06] text-slate-500 hover:text-rose-400 transition-colors"
                    >
                      <Trash size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Create Watchlist Form */}
            <form onSubmit={handleCreateWatchlist} className="pt-3 border-t border-white/[0.04] flex gap-2">
              <input
                type="text"
                placeholder="New List Name..."
                value={newWatchlistName}
                onChange={(e) => setNewWatchlistName(e.target.value)}
                className="premium-input text-xs py-1.5 flex-1 min-w-0"
              />
              <button
                type="submit"
                className="p-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl flex items-center justify-center shrink-0 active:scale-95 transition-all shadow-lg shadow-indigo-500/10"
              >
                <Plus size={14} />
              </button>
            </form>
          </div>
        </div>

        {/* Right Section: Watchlist detail & stocks table */}
        <div className="lg:col-span-3 space-y-4">
          {activeWatchlist ? (
            <div className="premium-card p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/[0.04] pb-4 gap-4">
                <div>
                  <h2 className="text-sm font-bold tracking-wide text-slate-100">
                    {activeWatchlist.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">{activeWatchlist.description || "Daftar pantau kustom."}</p>
                </div>

                {/* Add Stock Form */}
                <form onSubmit={handleAddStock} className="flex gap-2">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="BBRI or BBRI.JK"
                      value={tickerToAdd}
                      onChange={(e) => setTickerToAdd(e.target.value)}
                      className="premium-input text-xs py-1.5 pl-8 w-36 uppercase"
                    />
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  </div>
                  <button
                    type="submit"
                    className="flex items-center gap-1 px-3 py-1.5 bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white rounded-xl text-xs font-bold tracking-wider uppercase active:scale-95 transition-all shadow-lg shadow-indigo-500/10"
                  >
                    <PlusCircle size={14} />
                    ADD
                  </button>
                </form>
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 p-2.5 rounded-xl">
                  <AlertCircle size={14} />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Watchlist Table */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-white/[0.04] text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                      <th className="pb-3 text-left">Ticker</th>
                      <th className="pb-3 text-left">Company</th>
                      <th className="pb-3 text-left">Sector</th>
                      <th className="pb-3 text-right">Last Price</th>
                      <th className="pb-3 text-right">Opp Score</th>
                      <th className="pb-3 text-center">Class</th>
                      <th className="pb-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04] text-xs">
                    {activeWatchlist.stocks.length > 0 ? (
                      activeWatchlist.stocks.map((stock) => (
                        <tr key={stock.ticker} className="hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 font-mono font-bold text-indigo-400">
                            <Link href={`/stocks/${stock.ticker.replace(".JK", "")}`}>
                              {stock.ticker.replace(".JK", "")}
                            </Link>
                          </td>
                          <td className="py-3.5 text-slate-300 font-medium">{stock.name}</td>
                          <td className="py-3.5 text-slate-400 font-medium">{stock.sector}</td>
                          <td className="py-3.5 text-right font-mono font-bold text-slate-200">
                            {formatPrice(stock.price)}
                          </td>
                          <td className="py-3.5 text-right font-mono font-bold">
                            {stock.opportunity_score ? (
                              <span className={`px-2 py-0.5 rounded-md border ${getScoreColor(stock.opportunity_score)}`}>
                                {stock.opportunity_score.toFixed(0)}
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-3.5 text-center">
                            {stock.classification ? (
                              <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-md border ${getClassificationBadgeColor(stock.classification)}`}>
                                {stock.classification}
                              </span>
                            ) : (
                              <span className="text-slate-600">-</span>
                            )}
                          </td>
                          <td className="py-3.5 text-center">
                            <button
                              onClick={() => handleRemoveStock(stock.ticker)}
                              className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg hover:bg-white/[0.04] transition-colors"
                            >
                              <Trash size={13} />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-600 font-mono text-xs">
                          Belum ada saham di watchlist ini. Tambahkan kode ticker di kolom atas.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : isLoading ? (
            <div className="premium-card p-8 text-center">
              <div className="flex items-center justify-center gap-2 text-slate-500 text-xs font-mono">
                <RefreshCw size={13} className="animate-spin" />
                Memuat watchlist...
              </div>
            </div>
          ) : watchlists && watchlists.length === 0 ? (
            <div className="premium-card p-10 text-center space-y-3">
              <BookMarked className="h-8 w-8 text-slate-600 mx-auto" />
              <p className="text-slate-400 font-semibold text-sm">Belum ada watchlist</p>
              <p className="text-slate-600 font-mono text-xs">Buat watchlist pertama Anda menggunakan form di sebelah kiri.</p>
            </div>
          ) : (
            <div className="premium-card p-8 text-center text-slate-500 font-mono text-xs">
              Pilih watchlist dari daftar di sebelah kiri.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export const dynamic = "force-dynamic";
