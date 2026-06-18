import axios from "axios";

export interface LocalNewsArticle {
  title: string;
  summary: string;
  publisher: string;
  url: string;
  pubDate?: string;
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
    .replace(/<\/?[^>]+(>|$)/g, ""); // Strip any leftover HTML tags
}

export async function fetchLocalNews(ticker: string, companyName: string): Promise<LocalNewsArticle[]> {
  const cleanTicker = ticker.replace(".JK", "").toUpperCase();
  const cleanCompanyName = companyName.replace(/(Persero)|(Tbk)|\./gi, "").trim();

  // RSS Feeds from CNBC Indonesia & Kontan
  const feeds = [
    { url: "https://www.cnbcindonesia.com/market/rss", publisher: "CNBC Indonesia" },
    { url: "https://www.kontan.co.id/rss", publisher: "Kontan" }
  ];

  const matchedArticles: LocalNewsArticle[] = [];

  for (const feed of feeds) {
    try {
      // Use axios with timeout to prevent blocking
      const res = await axios.get(feed.url, { timeout: 4000 });
      const xml = res.data;

      // Extract <item> blocks
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      let match;

      while ((match = itemRegex.exec(xml)) !== null) {
        const itemXml = match[1];
        const title = decodeHtmlEntities(extractTagContent(itemXml, "title"));
        const description = decodeHtmlEntities(extractTagContent(itemXml, "description"));
        const link = extractTagContent(itemXml, "link");
        const pubDate = extractTagContent(itemXml, "pubDate");

        // Filter: match ticker code (as full word) or company name keywords
        const tickerRegex = new RegExp(`\\b${cleanTicker}\\b`, "i");
        const hasTicker = tickerRegex.test(title) || tickerRegex.test(description);

        const hasCompany = cleanCompanyName.split(" ").some((word) => {
          if (word.length < 3) return false; // Avoid matching short words like "TB"
          const wordRegex = new RegExp(word, "i");
          return wordRegex.test(title) || wordRegex.test(description);
        });

        if (hasTicker || hasCompany) {
          matchedArticles.push({
            title,
            summary: description.substring(0, 180) + (description.length > 180 ? "..." : ""),
            publisher: feed.publisher,
            url: link,
            pubDate
          });
        }
      }
    } catch (err) {
      console.warn(`Failed to fetch RSS feed from ${feed.publisher}:`, err);
    }
  }

  // Return unique articles (by title)
  const seenTitles = new Set<string>();
  return matchedArticles.filter((art) => {
    const isDuplicate = seenTitles.has(art.title.toLowerCase());
    seenTitles.add(art.title.toLowerCase());
    return !isDuplicate;
  });
}
