/**
 * IDX Foreign Flow Scraper
 * ─────────────────────────────────────────────────────────────────────────
 * Mengambil data foreign net buy/sell dari internal API IDX website.
 * Tidak perlu download/upload manual — semua otomatis.
 *
 * ✅ OPTIMIZED: In-memory cache 1 jam — fetch sekali, reuse sampai expired.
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
// ✅ Optimisasi #1: In-memory cache — TTL 1 jam (3_600_000 ms)
// ---------------------------------------------------------------------------
const CACHE_TTL_MS = 3_600_000; // 1 jam
let _flowCache: ForeignFlowData | null = null;
let _flowCacheAt = 0;

function getCached(): ForeignFlowData | null {
  if (_flowCache && Date.now() - _flowCacheAt < CACHE_TTL_MS) {
    return _flowCache;
  }
  return null;
}

function setCache(data: ForeignFlowData): void {
  _flowCache = data;
  _flowCacheAt = Date.now();
}

// ---------------------------------------------------------------------------
// Strategy 1: IDX Primary API (internal AJAX used by idx.co.id website)
// ---------------------------------------------------------------------------
async function fetchFromIDXPrimary(dateStr: string): Promise<ForeignFlowEntry[] | null> {
  try {
    const url = `https://www.idx.co.id/primary/TradingSummary/GetForeignSummaryByDate?language=id-id&start=0&length=9999&date=${dateStr}`;
    
    const res = await fetch(url, {
      headers: IDX_HEADERS,
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) return null;
    const json = await res.json();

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
// Main export — tries all strategies in order, with 1-hour cache
// ---------------------------------------------------------------------------
export async function fetchIDXForeignFlow(dateStr?: string): Promise<ForeignFlowData> {
  // ✅ Return cached result if still fresh (< 1 jam)
  const cached = getCached();
  if (cached) {
    const ageMin = Math.round((Date.now() - _flowCacheAt) / 60000);
    console.log(`[IDX Scraper] ✅ Cache hit — foreign flow data (${ageMin}m old, ${cached.entries.length} entries)`);
    return cached;
  }

  const today = dateStr || new Date().toISOString().split("T")[0];

  let entries: ForeignFlowEntry[] | null = null;
  let activeDate = today;

  // Strategy 1: IDX Primary API with up to 5 days lookback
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

  // Fallback to snapshot strategies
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

  if (!entries || entries.length === 0) {
    const empty: ForeignFlowData = {
      date: today,
      entries: [],
      top_buyers: [],
      top_sellers: [],
      total_net: 0,
      fetched_at: new Date().toISOString(),
    };
    // Cache empty too (avoids hammering IDX when market is closed)
    setCache(empty);
    return empty;
  }

  const sorted      = [...entries].sort((a, b) => b.foreign_net - a.foreign_net);
  const top_buyers  = sorted.slice(0, 10);
  const top_sellers = sorted.slice(-10).reverse();
  const total_net   = entries.reduce((sum, e) => sum + e.foreign_net, 0);

  const result: ForeignFlowData = {
    date: activeDate,
    entries,
    top_buyers,
    top_sellers,
    total_net,
    fetched_at: new Date().toISOString(),
  };

  // ✅ Store in cache
  setCache(result);
  console.log(`[IDX Scraper] ✅ Cached ${entries.length} foreign flow entries for 1 hour`);
  return result;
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
