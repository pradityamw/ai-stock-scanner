/**
 * SentimentAnalystAgent
 * ---------------------
 * Detects social media / news hype and crowd sentiment signals for a ticker.
 * Uses NLP keyword scoring on combined news + Yahoo Finance search results.
 * No external API keys required — works purely on free data sources.
 */

export interface SentimentResult {
  score: number;           // 0-100 (50 = neutral)
  label: "BULLISH_HYPE" | "BULLISH" | "NEUTRAL" | "BEARISH" | "BEARISH_HYPE";
  hype_score: number;      // 0-100: volume/velocity of mentions
  momentum_score: number;  // 0-100: directional sentiment strength
  signals: string[];       // key phrases that triggered signals
  article_count: number;
}

// ── Positive / Negative keyword banks ───────────────────────────────────────
const BULLISH_KEYWORDS = [
  // English
  "breakout", "bullish", "buy", "accumulate", "strong buy", "upgrade", "outperform",
  "beat", "surge", "rally", "momentum", "revenue growth", "profit growth", "record",
  "new high", "growth", "expansion", "acquisition", "dividend", "buyback", "undervalued",
  "catalyst", "opportunity", "target price", "upside", "positive", "strong earnings",
  // Indonesian
  "beli", "akumulasi", "naik", "menguat", "rekomendasi beli", "potensi naik",
  "laba meningkat", "dividen", "ekspansi", "buyback", "pertumbuhan", "prospek bagus",
  "undervalued", "murah", "breakout", "katalis", "peningkatan laba", "rekor",
  "kinerja positif", "pendapatan meningkat", "bisnis berkembang"
];

const BEARISH_KEYWORDS = [
  // English
  "bearish", "sell", "downgrade", "underperform", "miss", "decline", "drop",
  "weak", "loss", "debt", "overvalued", "bubble", "warning", "risk", "negative",
  "lawsuit", "fraud", "corruption", "investigation", "bankruptcy", "downside",
  "pressure", "slowdown", "concern", "miss estimates", "disappointing",
  // Indonesian
  "jual", "turun", "melemah", "rugi", "kerugian", "hutang tinggi", "gagal bayar",
  "default", "investigasi", "korupsi", "pailit", "bangkrut", "overvalued", "mahal",
  "tekanan", "penurunan", "merosot", "tersangka", "sengketa", "risiko"
];

const HYPE_KEYWORDS = [
  // High-velocity/excitement signals
  "trending", "viral", "hot stock", "rocket", "moon", "saham panas", "lagi ramai",
  "banyak yang beli", "ramai dibahas", "auto reject atas", "ARA", "ARB",
  "panic buy", "FOMO", "all time high", "ATH", "pump", "volume tinggi",
  "saham gorengan", "big move", "explosive", "massive", "huge volume"
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
}

function countKeywords(text: string, keywords: string[]): { count: number; matched: string[] } {
  const matched: string[] = [];
  let count = 0;
  for (const kw of keywords) {
    if (text.includes(kw.toLowerCase())) {
      count++;
      matched.push(kw);
    }
  }
  return { count, matched };
}

// ── Main Agent ───────────────────────────────────────────────────────────────

export class SentimentAnalystAgent {
  /**
   * Analyze sentiment from news articles and search results.
   * @param ticker   Stock ticker (e.g. "BBCA.JK")
   * @param articles Array of { title, summary?, publisher? } objects
   */
  analyze(
    ticker: string,
    articles: Array<{ title?: string; summary?: string; publisher?: string }>
  ): SentimentResult {
    if (!articles || articles.length === 0) {
      return this._neutral(ticker, 0);
    }

    let totalBullish = 0;
    let totalBearish = 0;
    let totalHype = 0;
    const signals: string[] = [];

    for (const art of articles) {
      const combined = normalizeText(
        [art.title ?? "", art.summary ?? ""].join(" ")
      );

      const bull = countKeywords(combined, BULLISH_KEYWORDS);
      const bear = countKeywords(combined, BEARISH_KEYWORDS);
      const hype = countKeywords(combined, HYPE_KEYWORDS);

      totalBullish += bull.count;
      totalBearish += bear.count;
      totalHype    += hype.count;

      signals.push(...bull.matched.slice(0, 2));
      signals.push(...bear.matched.slice(0, 1));
      signals.push(...hype.matched.slice(0, 2));
    }

    const articleCount = articles.length;

    // ── Normalize to 0-100 scores ──
    // Momentum: net bullish direction
    const netSentiment = totalBullish - totalBearish;
    const totalSignals = totalBullish + totalBearish + 1; // avoid /0
    const momentumRaw  = (netSentiment / totalSignals) * 100; // -100 to +100
    const momentum_score = Math.max(0, Math.min(100, 50 + momentumRaw * 0.5));

    // Hype: mention velocity (hype keywords + article density)
    const hypeRaw    = Math.min(totalHype * 10 + articleCount * 5, 100);
    const hype_score = Math.max(0, Math.min(100, hypeRaw));

    // Overall sentiment score: weighted blend
    const score = Math.round(momentum_score * 0.7 + hype_score * 0.3);

    // ── Label ──
    let label: SentimentResult["label"];
    if (score >= 80)      label = "BULLISH_HYPE";
    else if (score >= 60) label = "BULLISH";
    else if (score >= 40) label = "NEUTRAL";
    else if (score >= 20) label = "BEARISH";
    else                  label = "BEARISH_HYPE";

    // Deduplicate signals
    const uniqueSignals = [...new Set(signals)].slice(0, 6);

    return {
      score,
      label,
      hype_score:     Math.round(hype_score),
      momentum_score: Math.round(momentum_score),
      signals:        uniqueSignals,
      article_count:  articleCount
    };
  }

  private _neutral(ticker: string, articleCount: number): SentimentResult {
    return {
      score:          50,
      label:          "NEUTRAL",
      hype_score:     0,
      momentum_score: 50,
      signals:        [],
      article_count:  articleCount
    };
  }
}

export const sentimentAnalyst = new SentimentAnalystAgent();
