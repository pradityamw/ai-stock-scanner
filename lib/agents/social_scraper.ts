/**
 * SocialScraperAgent
 * ------------------
 * Scrapes real public social sentiment for IDX stocks from:
 *  1. Stockbit public symbol pages (Google-indexed content)
 *  2. Telegram public channel (sahamindo — most active IDX channel)
 *  3. Google News RSS Indonesia (finance keywords)
 *
 * ✅ OPTIMIZED:
 *  - Telegram: 1 channel only (was 3 serial + 300ms delay each)
 *  - All scrapers run fully in parallel
 *  - Timeouts reduced: 8s → 4s, 6s → 3s
 *  - Overall hard cap: 5 seconds (Promise.race with timeout)
 */

export interface SocialPost {
  source:    "stockbit" | "telegram" | "google_news" | "yahoo";
  title:     string;
  summary:   string;
  url?:      string;
  timestamp?: string;
}

// ── Only the most active IDX Telegram channel ────────────────────────────────
const TELEGRAM_CHANNEL = "sahamindo";

// ── Helpers ──────────────────────────────────────────────────────────────────

function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractBetween(text: string, start: string, end: string): string[] {
  const results: string[] = [];
  let idx = 0;
  while (true) {
    const s = text.indexOf(start, idx);
    if (s === -1) break;
    const e = text.indexOf(end, s + start.length);
    if (e === -1) break;
    results.push(text.slice(s + start.length, e));
    idx = e + end.length;
  }
  return results;
}

// ── Stockbit via Google News RSS ──────────────────────────────────────────────
async function scrapeStockbit(ticker: string): Promise<SocialPost[]> {
  const bare   = ticker.replace(".JK", "").toUpperCase();
  const posts: SocialPost[] = [];

  try {
    const query  = encodeURIComponent(`${bare} site:stockbit.com OR "${bare}" saham`);
    const rssUrl = `https://news.google.com/rss/search?q=${query}&hl=id&gl=ID&ceid=ID:id`;

    const res = await fetch(rssUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StockBot/1.0)" },
      signal: AbortSignal.timeout(4000) // ✅ 8s → 4s
    });

    if (!res.ok) return posts;
    const xml = await res.text();

    const items = extractBetween(xml, "<item>", "</item>");
    for (const item of items.slice(0, 5)) {
      const title   = stripHtml(extractBetween(item, "<title>", "</title>")[0] ?? "");
      const desc    = stripHtml(extractBetween(item, "<description>", "</description>")[0] ?? "");
      const link    = extractBetween(item, "<link>", "</link>")[0] ?? "";
      const pubDate = extractBetween(item, "<pubDate>", "</pubDate>")[0] ?? "";

      if (!title) continue;
      posts.push({
        source:    "stockbit",
        title,
        summary:   desc.slice(0, 200),
        url:       link,
        timestamp: pubDate
      });
    }
  } catch {
    // Silent fail
  }

  return posts;
}

// ── Telegram: single most-active channel ─────────────────────────────────────
async function scrapeTelegram(ticker: string): Promise<SocialPost[]> {
  const bare  = ticker.replace(".JK", "").toUpperCase();
  const posts: SocialPost[] = [];

  try {
    const url = `https://t.me/s/${TELEGRAM_CHANNEL}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StockBot/1.0)" },
      signal: AbortSignal.timeout(3000) // ✅ 6s → 3s
    });

    if (!res.ok) return posts;
    const html = await res.text();

    const messages = extractBetween(html, "tgme_widget_message_text", "</div>");
    for (const raw of messages.slice(0, 30)) {
      const cleaned = stripHtml(raw.replace(/^[^>]+>/, ""));
      if (!cleaned || !cleaned.toUpperCase().includes(bare)) continue;

      posts.push({
        source:  "telegram",
        title:   cleaned.slice(0, 100),
        summary: cleaned.slice(0, 200),
        url
      });

      if (posts.length >= 5) break;
    }
  } catch {
    // Silent fail
  }

  return posts;
}

// ── Google News RSS — Indonesian finance ─────────────────────────────────────
async function scrapeGoogleNewsID(ticker: string, name: string): Promise<SocialPost[]> {
  const bare   = ticker.replace(".JK", "");
  const query  = encodeURIComponent(`"${bare}" saham BEI`);
  const posts: SocialPost[] = [];

  try {
    const rssUrl = `https://news.google.com/rss/search?q=${query}&hl=id&gl=ID&ceid=ID:id`;
    const res    = await fetch(rssUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StockBot/1.0)" },
      signal: AbortSignal.timeout(4000) // ✅ 8s → 4s
    });

    if (!res.ok) return posts;
    const xml = await res.text();

    const items = extractBetween(xml, "<item>", "</item>");
    for (const item of items.slice(0, 6)) {
      const title   = stripHtml(extractBetween(item, "<title>", "</title>")[0] ?? "");
      const desc    = stripHtml(extractBetween(item, "<description>", "</description>")[0] ?? "");
      const link    = extractBetween(item, "<link>", "</link>")[0] ?? "";
      const pubDate = extractBetween(item, "<pubDate>", "</pubDate>")[0] ?? "";

      if (!title) continue;
      posts.push({
        source:    "google_news",
        title,
        summary:   desc.slice(0, 200),
        url:       link,
        timestamp: pubDate
      });
    }
  } catch {
    // Silent fail
  }

  return posts;
}

// ── Timeout wrapper — hard cap for entire scrape operation ────────────────────
function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))
  ]);
}

// ── Main Agent ───────────────────────────────────────────────────────────────
export class SocialScraperAgent {
  /**
   * Scrape all public social sources for a ticker.
   * ✅ All scrapers run in parallel, hard cap 5 seconds total.
   */
  async scrape(ticker: string, name: string): Promise<SocialPost[]> {
    // ✅ Run all scrapers in parallel with a 5s hard cap
    const scraped = await withTimeout(
      Promise.all([
        scrapeStockbit(ticker).catch(() => [] as SocialPost[]),
        scrapeTelegram(ticker).catch(() => [] as SocialPost[]),
        scrapeGoogleNewsID(ticker, name).catch(() => [] as SocialPost[])
      ]),
      5000,
      [[], [], []] as SocialPost[][]
    );

    const all = Array.isArray(scraped[0])
      ? [...(scraped[0] as SocialPost[]), ...(scraped[1] as SocialPost[]), ...(scraped[2] as SocialPost[])]
      : [];

    // Deduplicate by title prefix
    const seen  = new Set<string>();
    const deduped: SocialPost[] = [];
    for (const p of all) {
      const key = p.title.toLowerCase().trim().slice(0, 60);
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(p);
      }
    }

    return deduped;
  }

  /**
   * Convert SocialPost[] to the article format expected by SentimentAnalystAgent
   */
  toArticles(posts: SocialPost[]): { title: string; summary: string; publisher: string; url?: string; source?: string }[] {
    return posts.map((p) => ({
      title:     p.title,
      summary:   p.summary,
      url:       p.url,
      source:    p.source,
      publisher: p.source === "stockbit"    ? "Stockbit"    :
                 p.source === "telegram"    ? "Telegram"    :
                 p.source === "google_news" ? "Google News" : "Yahoo"
    }));
  }
}

export const socialScraper = new SocialScraperAgent();
