import { askLLM } from "./llm";

export interface NewsResult {
  score: number;
  catalyst_score: number;
  summary: string;
  articles: any[];
}

export class NewsAnalystAgent {
  async analyze(ticker: string, companyName: string, news: any[], options?: { skipLLM?: boolean }): Promise<NewsResult> {
    try {
      if (!news || news.length === 0) {
        return {
          score: 50.0,
          catalyst_score: 0.0,
          summary: "No recent news found for this stock. Sentiment is neutral.",
          articles: []
        };
      }

      // Build compact news text — hanya judul, maks 3 artikel
      let articlesText = "";
      news.slice(0, 3).forEach((art, idx) => {
        articlesText += `${idx + 1}.${art.title}\n`;
      });

      let parsed = { sentiment_score: 50.0, catalyst_score: 0.0, summary: "" };

      if (options?.skipLLM) {
        const fallback = this._fallbackAnalyze(news);
        parsed = {
          sentiment_score: fallback.score,
          catalyst_score: fallback.catalyst_score,
          summary: "Pending integrated analysis..."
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
          return this._fallbackAnalyze(news);
        }
      }

      return {
        score: parsed.sentiment_score ?? 50.0,
        catalyst_score: parsed.catalyst_score ?? 0.0,
        summary: parsed.summary || "Sentimen berita terpantau netral.",
        articles: news.slice(0, 5)
      };

    } catch (e) {
      console.error(`Error in news analysis: ${e}`);
      return this._fallbackAnalyze(news || []);
    }
  }

  private _fallbackAnalyze(news: any[]): NewsResult {
    let sentiment_score = 50.0;
    let catalyst_score = 0.0;
    const positiveKeywords = ["naik", "untung", "profit", "bullish", "akuisisi", "dividen", "tumbuh", "ekspansi", "rekor"];
    const negativeKeywords = ["turun", "rugi", "bearish", "sanksi", "tuntut", "utang", "pangkas", "inflasi", "merosot"];

    let posCount = 0;
    let negCount = 0;

    news.forEach((art) => {
      const titleLower = (art.title || "").toLowerCase();
      const summaryLower = (art.summary || "").toLowerCase();

      positiveKeywords.forEach((word) => {
        if (titleLower.includes(word) || summaryLower.includes(word)) posCount++;
      });

      negativeKeywords.forEach((word) => {
        if (titleLower.includes(word) || summaryLower.includes(word)) negCount++;
      });
    });

    let summary = "Sentimen berita netral dengan volume pemberitaan yang seimbang.";

    if (posCount > negCount) {
      sentiment_score = 65.0 + Math.min(posCount * 5, 20.0);
      catalyst_score = Math.min(posCount * 15, 80.0);
      summary = "Sentimen berita positif dari beberapa artikel/laporan terkait kinerja dan rencana korporasi.";
    } else if (negCount > posCount) {
      sentiment_score = 35.0 - Math.min(negCount * 5, 20.0);
      catalyst_score = Math.min(negCount * 15, 80.0);
      summary = "Sentimen berita terpantau negatif karena adanya kendala operasional, gugatan, atau penurunan laba.";
    }

    return {
      score: sentiment_score,
      catalyst_score,
      summary,
      articles: news.slice(0, 5)
    };
  }
}
