/**
 * Yahoo Finance wrapper — bypasses strict TypeScript type checking for yahoo-finance2.
 * 
 * The `yahoo-finance2` module's `.quote()`, `.historical()`, and `.quoteSummary()` 
 * methods have a `this`-context TypeScript constraint that errors when called from
 * Next.js API routes. We use a dynamic import cast to bypass this.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
let _yf: any = null;

async function getYF() {
  if (!_yf) {
    const mod = await import("yahoo-finance2");
    const YahooFinance = (mod.default || mod) as any;
    _yf = new YahooFinance();
  }
  return _yf;
}

// Simple in-memory cache
const cache = new Map<string, { data: any; expiry: number }>();
const CACHE_TTL: Record<string, number> = {
  quote: 60 * 1000,         // 1 minute for real-time quotes (IHSG, sector reps)
  quoteSummary: 10 * 60 * 1000, // 10 minutes for fundamental statements
  historical: 30 * 60 * 1000,   // 30 minutes for historical stock charts
  search: 15 * 60 * 1000,       // 15 minutes for news searches
};
const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes default

// Synchronous proxy — resolves lazily on first call
const yahooFinance: any = new Proxy({} as any, {
  get(_target, prop: string) {
    return async (...args: any[]) => {
      const cacheKey = `${prop}:${JSON.stringify(args)}`;
      const now = Date.now();
      const cached = cache.get(cacheKey);

      if (cached && cached.expiry > now) {
        return cached.data;
      }

      const yf = await getYF();
      
      const timeoutMs = 6000;
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Yahoo Finance API timeout on '${prop}' after ${timeoutMs}ms`)), timeoutMs)
      );

      const result = await Promise.race([
        yf[prop](...args),
        timeoutPromise
      ]);

      // Save to cache
      const ttl = CACHE_TTL[prop] ?? DEFAULT_TTL;
      cache.set(cacheKey, {
        data: result,
        expiry: now + ttl
      });

      return result;
    };
  }
});

export default yahooFinance;
