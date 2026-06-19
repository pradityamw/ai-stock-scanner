import axios from "axios";

export interface LocalNewsArticle {
  title: string;
  summary: string;
  publisher: string;
  url: string;
  source?: string;
  pubDate?: string;
  /** Credibility weight 0.0–1.0 — higher = more reliable financial source */
  weight?: number;
}

// ---------------------------------------------------------------------------
// Source credibility weights
// ---------------------------------------------------------------------------
export const SOURCE_WEIGHTS: Record<string, number> = {
  kontan:          1.0,   // Dedicated financial daily — highest reliability
  bisnis:          0.9,   // Financial news — very reliable
  cnbc_indonesia:  0.9,   // Financial but broader — very reliable
  investor_id:     0.85,  // Financial focused
  detik_finance:   0.75,  // General + finance section
  yahoo:           0.7,   // Often aggregated/reposted — moderate
  google_news:     0.6,   // Aggregator — quality varies
  stockbit:        0.5,   // Social platform — mix of retail opinions
  telegram:        0.4,   // Unverified — potentially pump/dump content
  other:           0.55,  // Default fallback
};

/** Map a raw publisher/source string to a weight */
export function getSourceWeight(source: string): number {
  const s = (source || "").toLowerCase().replace(/[\s.]+/g, "_");
  if (s.includes("kontan"))         return SOURCE_WEIGHTS.kontan;
  if (s.includes("bisnis"))         return SOURCE_WEIGHTS.bisnis;
  if (s.includes("cnbc"))           return SOURCE_WEIGHTS.cnbc_indonesia;
  if (s.includes("investor"))       return SOURCE_WEIGHTS.investor_id;
  if (s.includes("detik"))          return SOURCE_WEIGHTS.detik_finance;
  if (s.includes("yahoo"))          return SOURCE_WEIGHTS.yahoo;
  if (s.includes("google"))         return SOURCE_WEIGHTS.google_news;
  if (s.includes("stockbit"))       return SOURCE_WEIGHTS.stockbit;
  if (s.includes("telegram"))       return SOURCE_WEIGHTS.telegram;
  return SOURCE_WEIGHTS.other;
}

// Simple XML tag content extractor using RegExp
function extractTagContent(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))</${tag}>`, "i");
  const match = xml.match(regex);
  if (match) {
    return (match[1] || match[2] || "").trim();
  }
  return "";
}

// Helper to decode basic HTML entities
function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<\/?[^>]+>|$/g, ""); // Strip any leftover HTML tags
}

// Parse articles from a single RSS XML string
function parseRSSFeed(xml: string, publisher: string): LocalNewsArticle[] {
  const articles: LocalNewsArticle[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  const weight = getSourceWeight(publisher);
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemXml     = match[1];
    const title       = decodeHtmlEntities(extractTagContent(itemXml, "title"));
    const description = decodeHtmlEntities(extractTagContent(itemXml, "description"));
    const link        = extractTagContent(itemXml, "link");
    const pubDate     = extractTagContent(itemXml, "pubDate");

    if (title) {
      articles.push({
        title,
        summary:   description.substring(0, 180) + (description.length > 180 ? "..." : ""),
        publisher,
        url:       link,
        source:    publisher.toLowerCase().replace(/\s+/g, "_"),
        pubDate,
        weight,
      });
    }
  }
  return articles;
}

// ✅ OPTIMIZED: fetch both RSS feeds in parallel (was serial for loop)
export async function fetchLocalNews(ticker: string, companyName: string): Promise<LocalNewsArticle[]> {
  const cleanTicker      = ticker.replace(".JK", "").toUpperCase();
  const cleanCompanyName = companyName.replace(/(Persero)|(Tbk)|\./gi, "").trim();
  const nameWords        = cleanCompanyName.split(" ").filter((w) => w.length >= 3);

  // ✅ Build ticker regex once
  const tickerRegex = new RegExp(`\\b${cleanTicker}\\b`, "i");

  const feeds = [
    { url: "https://www.cnbcindonesia.com/market/rss", publisher: "CNBC Indonesia" },
    { url: "https://www.kontan.co.id/rss",             publisher: "Kontan"          },
  ];

  // ✅ Fetch both feeds in parallel with 3s timeout (was serial, 4s each)
  const feedResults = await Promise.allSettled(
    feeds.map(({ url, publisher }) =>
      axios
        .get(url, { timeout: 3000 })
        .then((res) => parseRSSFeed(res.data, publisher))
        .catch(() => [] as LocalNewsArticle[])
    )
  );

  // Merge all articles, filter by ticker/company match
  const allArticles: LocalNewsArticle[] = [];
  for (const result of feedResults) {
    if (result.status === "fulfilled") {
      allArticles.push(...result.value);
    }
  }

  const matched = allArticles.filter((art) => {
    const titleLower = (art.title || "").toLowerCase();
    const descLower  = (art.summary || "").toLowerCase();
    const hasTicker  = tickerRegex.test(art.title) || tickerRegex.test(art.summary);
    const hasCompany = nameWords.some((word) => {
      const wRe = new RegExp(word, "i");
      return wRe.test(titleLower) || wRe.test(descLower);
    });
    return hasTicker || hasCompany;
  });

  // Deduplicate by title
  const seenTitles = new Set<string>();
  return matched.filter((art) => {
    const key = art.title.toLowerCase();
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });
}
