import { askLLM } from "./llm";
import { getSourceWeight } from "../local_news";

export type ScanTimeframe = "INTRADAY" | "SWING" | "LONGTERM" | "GENERAL";

export interface NewsResult {
  score: number;
  catalyst_score: number;
  summary: string;
  articles: any[];
}

// ---------------------------------------------------------------------------
// Timeframe-specific positive/negative keyword sets
// INTRADAY: breaking news, short-term catalyst
// SWING: medium-term momentum, sector rotation
// LONGTERM: fundamentals, earnings, dividends, M&A
// ---------------------------------------------------------------------------
const KEYWORDS: Record<ScanTimeframe, { positive: string[]; negative: string[] }> = {
  INTRADAY: {
    positive: [
      "naik", "profit", "bullish", "akuisisi", "dividen", "rekor",
      "breakout", "volume", "katalis", "beli", "rally", "surge",
      "melesat", "kontrak baru", "penawaran", "buyback",
    ],
    negative: [
      "turun", "rugi", "bearish", "sanksi", "tuntut", "utang",
      "merosot", "jual", "gagal", "kebangkrutan", "delisting",
    ],
  },
  SWING: {
    positive: [
      "naik", "profit", "bullish", "akuisisi", "dividen", "tumbuh",
      "ekspansi", "rekor", "kontrak", "optimis", "kenaikan", "laba",
      "pendapatan", "rally", "pasar positif",
    ],
    negative: [
      "turun", "rugi", "bearish", "sanksi", "tuntut", "utang",
      "pangkas", "inflasi", "merosot", "penurunan laba", "gagal bayar",
    ],
  },
  LONGTERM: {
    positive: [
      "dividen", "laba bersih", "pendapatan", "ekspansi", "akuisisi",
      "pertumbuhan", "rekor kinerja", "buyback", "tumbuh", "efisiensi",
      "kontrak jangka panjang", "anak usaha", "capex", "inovasi",
      "margin meningkat", "revenue growth",
    ],
    negative: [
      "rugi bersih", "penurunan pendapatan", "default", "utang meningkat",
      "delisting", "pailit", "sanksi OJK", "gugatan", "right issue terdilusi",
      "kerugian operasional", "pangkas dividen",
    ],
  },
  GENERAL: {
    positive: ["naik", "untung", "profit", "bullish", "akuisisi", "dividen", "tumbuh", "ekspansi", "rekor"],
    negative: ["turun", "rugi", "bearish", "sanksi", "tuntut", "utang", "pangkas", "inflasi", "merosot"],
  },
};

export class NewsAnalystAgent {
  async analyze(
    ticker: string,
    companyName: string,
    news: any[],
    options?: { skipLLM?: boolean; timeframe?: ScanTimeframe }
  ): Promise<NewsResult> {
    try {
      if (!news || news.length === 0) {
        return {
          score: 50.0,
          catalyst_score: 0.0,
          summary: "No recent news found for this stock. Sentiment is neutral.",
          articles: [],
        };
      }

      // Build compact news text — hanya judul, maks 3 artikel
      let articlesText = "";
      news.slice(0, 3).forEach((art, idx) => {
        articlesText += `${idx + 1}.${art.title}\n`;
      });

      let parsed = { sentiment_score: 50.0, catalyst_score: 0.0, summary: "" };

      if (options?.skipLLM) {
        const fallback = this._fallbackAnalyze(news, options?.timeframe ?? "GENERAL");
        parsed = {
          sentiment_score: fallback.score,
          catalyst_score: fallback.catalyst_score,
          summary: "Pending integrated analysis...",
        };
      } else {
        try {
          const systemPrompt =
            "Analis sentimen berita saham IDX. " +
            'Jawab HANYA JSON: {"sentiment_score":75,"catalyst_score":60,"summary":"1 kalimat Indonesian"}';
          const userPrompt = `${ticker}\n${articlesText}`;
          const response = await askLLM(systemPrompt, userPrompt);

          let content = response.trim();
          if (content.startsWith("```")) {
            const lines = content.split("\n");
            content = lines.slice(1, lines[lines.length - 1] === "```" ? -1 : undefined).join("\n");
          }
          content = content.trim();
          if (content.startsWith("{") && content.endsWith("}")) {
            parsed = JSON.parse(content);
          } else {
            throw new Error("Response is not a valid JSON: " + content.substring(0, 40));
          }
        } catch (err: any) {
          console.warn("News LLM analysis unavailable (fallback to rules):", err.message || err);
          return this._fallbackAnalyze(news, options?.timeframe ?? "GENERAL");
        }
      }

      return {
        score: parsed.sentiment_score ?? 50.0,
        catalyst_score: parsed.catalyst_score ?? 0.0,
        summary: parsed.summary || "Sentimen berita terpantau netral.",
        articles: news.slice(0, 5),
      };
    } catch (e) {
      console.error(`Error in news analysis: ${e}`);
      return this._fallbackAnalyze(news || [], options?.timeframe ?? "GENERAL");
    }
  }

  // ---------------------------------------------------------------------------
  // Weighted fallback: applies source credibility weight to each article's
  // positive/negative signal before aggregating the final sentiment score.
  // ---------------------------------------------------------------------------
  private _fallbackAnalyze(news: any[], timeframe: ScanTimeframe = "GENERAL"): NewsResult {
    const keywords = KEYWORDS[timeframe] ?? KEYWORDS.GENERAL;

    let weightedPosSum = 0;
    let weightedNegSum = 0;
    let totalWeight    = 0;

    news.forEach((art) => {
      const titleLower   = (art.title   || "").toLowerCase();
      const summaryLower = (art.summary || "").toLowerCase();
      // Get source weight — article.weight preferred, fall back to source string lookup
      const w = typeof art.weight === "number"
        ? art.weight
        : getSourceWeight(art.source || art.publisher || "");

      let posHits = 0;
      let negHits = 0;

      keywords.positive.forEach((word) => {
        if (titleLower.includes(word) || summaryLower.includes(word)) posHits++;
      });
      keywords.negative.forEach((word) => {
        if (titleLower.includes(word) || summaryLower.includes(word)) negHits++;
      });

      weightedPosSum += posHits * w;
      weightedNegSum += negHits * w;
      totalWeight    += w;
    });

    let sentiment_score = 50.0;
    let catalyst_score  = 0.0;
    let summary = "Sentimen berita netral dengan volume pemberitaan yang seimbang.";

    const net = weightedPosSum - weightedNegSum;

    if (net > 0) {
      sentiment_score = Math.min(95, 55 + net * 6);
      catalyst_score  = Math.min(80, net * 15);
      summary = "Sentimen berita positif dari beberapa artikel/laporan terkait kinerja dan rencana korporasi.";
    } else if (net < 0) {
      sentiment_score = Math.max(10, 45 + net * 6); // net is negative, so this lowers score
      catalyst_score  = Math.min(80, Math.abs(net) * 15);
      summary = "Sentimen berita terpantau negatif karena adanya kendala operasional, gugatan, atau penurunan laba.";
    }

    // Timeframe-specific summary prefix
    const prefix: Record<ScanTimeframe, string> = {
      INTRADAY: "[Intraday] ",
      SWING:    "[Swing] ",
      LONGTERM: "[Longterm] ",
      GENERAL:  "",
    };

    return {
      score: Math.round(sentiment_score * 100) / 100,
      catalyst_score: Math.round(catalyst_score * 100) / 100,
      summary: prefix[timeframe] + summary,
      articles: news.slice(0, 5),
    };
  }
}
