/**
 * IDX Foreign Flow Scraper
 * ─────────────────────────────────────────────────────────────────────────
 * Mengambil data foreign net buy/sell dari internal API IDX website.
 * Tidak perlu download/upload manual — semua otomatis.
 *
 * Endpoint yang digunakan adalah internal AJAX endpoint milik idx.co.id
 * yang dipakai oleh halaman statistik mereka sendiri.
 */

const IDX_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
  "Referer": "https://www.idx.co.id/",
  "Origin": "https://www.idx.co.id",
};

export interface ForeignFlowEntry {
  ticker: string;         // e.g. "BBRI"
  ticker_full: string;    // e.g. "BBRI.JK"
  foreign_buy: number;    // IDR value
  foreign_sell: number;   // IDR value
  foreign_net: number;    // positive = net buy, negative = net sell
  signal: "BUY" | "SELL" | "NEUTRAL";
}

export interface ForeignFlowData {
  date: string;
  entries: ForeignFlowEntry[];
  top_buyers: ForeignFlowEntry[];
  top_sellers: ForeignFlowEntry[];
  total_net: number;
  fetched_at: string;
}

// ---------------------------------------------------------------------------
// Strategy 1: IDX Primary API (internal AJAX used by idx.co.id website)
// ---------------------------------------------------------------------------
async function fetchFromIDXPrimary(dateStr: string): Promise<ForeignFlowEntry[] | null> {
  try {
    // This is the internal API endpoint used by idx.co.id statistics pages
    const url = `https://www.idx.co.id/primary/TradingSummary/GetForeignSummaryByDate?language=id-id&start=0&length=9999&date=${dateStr}`;
    
    const res = await fetch(url, {
      headers: IDX_HEADERS,
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) return null;
    const json = await res.json();

    // IDX API returns { data: [...], recordsTotal: N }
    const rows = json?.data || json?.Data || [];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    return rows.map((row: any) => {
      const ticker = (row.StockCode || row.stockCode || row.code || "").trim();
      const fBuy   = parseFloat(row.ForeignBuy  || row.foreignBuy  || row.FBuy  || "0") || 0;
      const fSell  = parseFloat(row.ForeignSell || row.foreignSell || row.FSell || "0") || 0;
      const fNet   = fBuy - fSell;
      return {
        ticker,
        ticker_full: ticker ? `${ticker}.JK` : "",
        foreign_buy:  fBuy,
        foreign_sell: fSell,
        foreign_net:  fNet,
        signal: fNet > 1_000_000_000 ? "BUY" : fNet < -1_000_000_000 ? "SELL" : "NEUTRAL",
      } as ForeignFlowEntry;
    }).filter((e: ForeignFlowEntry) => e.ticker.length > 0);

  } catch (err) {
    console.warn("[IDX Scraper] Strategy 1 failed:", err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Strategy 2: IDX Stock Snapshot with Foreign Fields
// ---------------------------------------------------------------------------
async function fetchFromIDXSnapshot(): Promise<ForeignFlowEntry[] | null> {
  try {
    const url = "https://www.idx.co.id/primary/StockData/GetAllStockSnapshot?language=id-id&start=0&length=9999";
    const res = await fetch(url, {
      headers: IDX_HEADERS,
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const rows = json?.data || json?.Data || [];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    // Filter only entries that have foreign flow data
    const withForeign = rows.filter((r: any) =>
      r.ForeignBuy != null || r.foreignBuy != null
    );
    if (withForeign.length === 0) return null;

    return withForeign.map((row: any) => {
      const ticker = (row.StockCode || row.stockCode || "").trim();
      const fBuy   = parseFloat(row.ForeignBuy  || row.foreignBuy  || "0") || 0;
      const fSell  = parseFloat(row.ForeignSell || row.foreignSell || "0") || 0;
      const fNet   = fBuy - fSell;
      return {
        ticker,
        ticker_full: `${ticker}.JK`,
        foreign_buy:  fBuy,
        foreign_sell: fSell,
        foreign_net:  fNet,
        signal: fNet > 1_000_000_000 ? "BUY" : fNet < -1_000_000_000 ? "SELL" : "NEUTRAL",
      } as ForeignFlowEntry;
    }).filter((e: ForeignFlowEntry) => e.ticker.length > 0);

  } catch (err) {
    console.warn("[IDX Scraper] Strategy 2 failed:", err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Strategy 3: IDX Listed Company with Foreign Summary
// ---------------------------------------------------------------------------
async function fetchFromIDXListedCompany(): Promise<ForeignFlowEntry[] | null> {
  try {
    const url = "https://www.idx.co.id/primary/ListedCompany/GetStockWithForeign?language=id-id&start=0&length=9999";
    const res = await fetch(url, {
      headers: IDX_HEADERS,
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const rows = json?.data || json?.Data || [];
    if (!Array.isArray(rows) || rows.length === 0) return null;

    return rows.map((row: any) => {
      const ticker = (row.StockCode || row.stockCode || "").trim();
      const fBuy   = parseFloat(row.ForeignBuy  || "0") || 0;
      const fSell  = parseFloat(row.ForeignSell || "0") || 0;
      const fNet   = fBuy - fSell;
      return {
        ticker,
        ticker_full: `${ticker}.JK`,
        foreign_buy:  fBuy,
        foreign_sell: fSell,
        foreign_net:  fNet,
        signal: fNet > 1_000_000_000 ? "BUY" : fNet < -1_000_000_000 ? "SELL" : "NEUTRAL",
      } as ForeignFlowEntry;
    }).filter((e: ForeignFlowEntry) => e.ticker.length > 0);

  } catch (err) {
    console.warn("[IDX Scraper] Strategy 3 failed:", err);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Main export — tries all strategies in order
// ---------------------------------------------------------------------------
export async function fetchIDXForeignFlow(dateStr?: string): Promise<ForeignFlowData> {
  const today = dateStr || new Date().toISOString().split("T")[0];

  // Try strategies in order
  let entries: ForeignFlowEntry[] | null = null;
  let activeDate = today;

  // Strategy 1: IDX Primary API with up to 5 days lookback for weekend/holiday robustness
  const baseDate = dateStr ? new Date(dateStr) : new Date();
  for (let i = 0; i < 5; i++) {
    const checkDate = new Date(baseDate.getTime());
    checkDate.setDate(baseDate.getDate() - i);
    const dateStrToCheck = checkDate.toISOString().split("T")[0];
    
    const checkEntries = await fetchFromIDXPrimary(dateStrToCheck);
    if (checkEntries && checkEntries.length > 0) {
      entries = checkEntries;
      activeDate = dateStrToCheck;
      console.log(`[IDX Scraper] Found foreign summary data for date: ${activeDate}`);
      break;
    }
  }

  // Fallback to snapshot strategies if lookback failed
  if (!entries || entries.length === 0) {
    entries = await fetchFromIDXSnapshot();
    if (entries && entries.length > 0) {
      console.log(`[IDX Scraper] Found foreign data via Snapshot Strategy`);
    }
  }
  if (!entries || entries.length === 0) {
    entries = await fetchFromIDXListedCompany();
    if (entries && entries.length > 0) {
      console.log(`[IDX Scraper] Found foreign data via Listed Company Strategy`);
    }
  }

  // If all fail, return empty result
  if (!entries || entries.length === 0) {
    return {
      date: today,
      entries: [],
      top_buyers: [],
      top_sellers: [],
      total_net: 0,
      fetched_at: new Date().toISOString(),
    };
  }

  // Sort by net flow
  const sorted = [...entries].sort((a, b) => b.foreign_net - a.foreign_net);
  const top_buyers  = sorted.slice(0, 10);
  const top_sellers = sorted.slice(-10).reverse();
  const total_net   = entries.reduce((sum, e) => sum + e.foreign_net, 0);

  return {
    date: activeDate,
    entries,
    top_buyers,
    top_sellers,
    total_net,
    fetched_at: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Quick lookup: get signal for a specific ticker
// ---------------------------------------------------------------------------
export function getTickerForeignSignal(
  data: ForeignFlowData,
  ticker: string
): { signal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN"; net_buy: number | null } {
  const clean = ticker.replace(".JK", "").toUpperCase();
  const entry = data.entries.find((e) => e.ticker === clean || e.ticker_full === ticker);
  if (!entry) return { signal: "UNKNOWN", net_buy: null };
  return { signal: entry.signal, net_buy: entry.foreign_net };
}
