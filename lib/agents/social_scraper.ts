/**
 * SocialScraperAgent
 * ------------------
 * Scrapes real public social sentiment for IDX stocks from:
 *  1. Stockbit public symbol pages (Google-indexed content)
 *  2. Telegram public channels (t.me/s/ preview)
 *  3. Google News RSS Indonesia (finance keywords)
 *
 * Returns enriched article list for NLP scoring by SentimentAnalystAgent.
 */

export interface SocialPost {
  source:    "stockbit" | "telegram" | "google_news" | "yahoo";
  title:     string;
  summary:   string;
  url?:      string;
  timestamp?: string;
}

// ── Public Telegram channels covering IDX stocks ────────────────────────────
const TELEGRAM_CHANNELS = [
  "sahamindo",
  "saham_bursaefek",
  "idxstock",
  "bursaefekindo",
  "sahamprofit",
];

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

// ── Stockbit public page scraper ─────────────────────────────────────────────
// Uses Google's cache/index of stockbit discussion pages
async function scrapeStockbit(ticker: string): Promise<SocialPost[]> {
  const bare   = ticker.replace(".JK", "").toUpperCase();
  const posts: SocialPost[] = [];

  try {
    // Google News RSS search targeting stockbit.com indexed content
    const query = encodeURIComponent(`${bare} site:stockbit.com OR "${bare}" saham`);
    const rssUrl = `https://news.google.com/rss/search?q=${query}&hl=id&gl=ID&ceid=ID:id`;

    const res = await fetch(rssUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; StockBot/1.0)" },
      signal: AbortSignal.timeout(8000)
    });

    if (!res.ok) return posts;
    const xml = await res.text();

    // Extract items from RSS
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
  } catch (err) {
    // Silent fail
  }

  return posts;
}

// ── Telegram public channel scraper ─────────────────────────────────────────
async function scrapeTelegram(ticker: string): Promise<SocialPost[]> {
  const bare  = ticker.replace(".JK", "").toUpperCase();
  const posts: SocialPost[] = [];

  for (const channel of TELEGRAM_CHANNELS.slice(0, 3)) {
    try {
      const url = `https://t.me/s/${channel}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; StockBot/1.0)" },
        signal: AbortSignal.timeout(6000)
      });

      if (!res.ok) continue;
      const html = await res.text();

      // Extract message texts
      const messages = extractBetween(html, "tgme_widget_message_text", "</div>");
      for (const raw of messages.slice(0, 20)) {
        // Remove the class attribute prefix and HTML tags
        const cleaned = stripHtml(raw.replace(/^[^>]+>/, ""));
        if (!cleaned) continue;

        // Only keep messages mentioning this ticker
        if (!cleaned.toUpperCase().includes(bare)) continue;

        posts.push({
          source:  "telegram",
          title:   cleaned.slice(0, 100),
          summary: cleaned.slice(0, 200),
          url:     url
        });

        if (posts.length >= 5) break;
      }

      if (posts.length >= 5) break;

      // Small delay between channels
      await new Promise((r) => setTimeout(r, 300));
    } catch {
      continue;
    }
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
      signal: AbortSignal.timeout(8000)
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

// ── Main Agent ───────────────────────────────────────────────────────────────
export class SocialScraperAgent {
  /**
   * Scrape all public social sources for a ticker.
   * Returns combined array of posts for NLP scoring.
   */
  async scrape(ticker: string, name: string): Promise<SocialPost[]> {
    // Run all scrapers in parallel
    const [stockbitPosts, telegramPosts, googlePosts] = await Promise.all([
      scrapeStockbit(ticker).catch(() => [] as SocialPost[]),
      scrapeTelegram(ticker).catch(() => [] as SocialPost[]),
      scrapeGoogleNewsID(ticker, name).catch(() => [] as SocialPost[])
    ]);

    const all = [...stockbitPosts, ...telegramPosts, ...googlePosts];

    // Tag sources and deduplicate by title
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
  toArticles(posts: SocialPost[]): { title: string; summary: string; publisher: string }[] {
    return posts.map((p) => ({
      title:     p.title,
      summary:   p.summary,
      publisher: p.source === "stockbit"    ? "Stockbit"    :
                 p.source === "telegram"    ? "Telegram"    :
                 p.source === "google_news" ? "Google News" : "Yahoo"
    }));
  }
}

export const socialScraper = new SocialScraperAgent();
