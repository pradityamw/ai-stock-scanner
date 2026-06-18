import { Stock, StockDetail, PriceHistoryItem, MarketBreadth, SectorData, Watchlist, DailyReport } from "./types";

// Use relative URLs so it works both locally and on Vercel
const fetcher = async (url: string, options?: RequestInit) => {
  const res = await fetch(url, options);
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(error?.error || `HTTP ${res.status}`);
  }
  return res.json();
};

export const api = {
  // Stocks
  getStocks: async (params?: { sector?: string; search?: string }): Promise<Stock[]> => {
    const qs = new URLSearchParams();
    if (params?.sector) qs.set("sector", params.sector);
    if (params?.search) qs.set("search", params.search);
    return fetcher(`/api/stocks${qs.toString() ? "?" + qs.toString() : ""}`);
  },

  getTopIntraday: async (): Promise<any[]> => {
    return fetcher("/api/stocks/top/intraday");
  },

  getTopSwing: async (): Promise<any[]> => {
    return fetcher("/api/stocks/top/swing");
  },

  getTopLongterm: async (): Promise<any[]> => {
    return fetcher("/api/stocks/top/longterm");
  },

  getStockDetail: async (ticker: string): Promise<StockDetail> => {
    return fetcher(`/api/stocks/${ticker}`);
  },

  getPriceHistory: async (ticker: string, period: string = "3mo"): Promise<PriceHistoryItem[]> => {
    return fetcher(`/api/stocks/${ticker}/price-history?period=${period}`);
  },

  getScoresHistory: async (ticker: string): Promise<any[]> => {
    return fetcher(`/api/stocks/${ticker}/scores-history`);
  },

  // Market Breadth & Sectors
  getMarketBreadth: async (): Promise<MarketBreadth> => {
    return fetcher("/api/market/breadth");
  },

  getSectorPerformance: async (): Promise<SectorData[]> => {
    return fetcher("/api/market/sectors");
  },

  getMarketRegime: async (): Promise<any> => {
    return fetcher("/api/market/regime");
  },

  getForeignFlow: async (date?: string): Promise<any> => {
    const qs = date ? `?date=${date}` : "";
    return fetcher(`/api/market/foreign-flow${qs}`);
  },

  // Watchlists
  getWatchlists: async (): Promise<Watchlist[]> => {
    return fetcher("/api/watchlists");
  },

  createWatchlist: async (name: string, description?: string): Promise<Watchlist> => {
    return fetcher("/api/watchlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, description }),
    });
  },

  deleteWatchlist: async (id: number): Promise<void> => {
    await fetcher(`/api/watchlists/${id}`, { method: "DELETE" });
  },

  addStockToWatchlist: async (id: number, ticker: string): Promise<any> => {
    return fetcher(`/api/watchlists/${id}/stocks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker }),
    });
  },

  removeStockFromWatchlist: async (id: number, ticker: string): Promise<any> => {
    return fetcher(`/api/watchlists/${id}/stocks/${ticker}`, { method: "DELETE" });
  },

  // Scanner
  runScan: async (weights?: Record<string, number>): Promise<any> => {
    return fetcher("/api/scanner/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(weights || {}),
    });
  },

  getScanStatus: async (): Promise<any> => {
    return fetcher("/api/scanner/status");
  },

  getScanResults: async (): Promise<any[]> => {
    return fetcher("/api/scanner/results");
  },

  getBacktestResults: async (): Promise<any> => {
    return fetcher("/api/scanner/backtest");
  },

  optimizeWeights: async (): Promise<any> => {
    return fetcher("/api/scanner/optimize-weights");
  },

  // Analytics
  getAccuracyStats: async (): Promise<any> => {
    return fetcher("/api/analytics/accuracy");
  },

  // Reports
  getReports: async (): Promise<DailyReport[]> => {
    return fetcher("/api/reports");
  },

  getLatestReport: async (reportType: string = "PRE_MARKET"): Promise<DailyReport> => {
    return fetcher(`/api/reports/latest?report_type=${reportType}`);
  },

  generateReport: async (reportType: string): Promise<any> => {
    return fetcher(`/api/reports/generate?report_type=${reportType}`, { method: "POST" });
  },
};

export default api;
