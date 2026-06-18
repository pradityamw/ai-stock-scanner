import { askLLM } from "./llm";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function stripCodeBlock(text: string): string {
  const t = text.trim();
  if (t.startsWith("```")) {
    const lines = t.split("\n");
    return lines.slice(1, lines[lines.length - 1] === "```" ? -1 : undefined).join("\n");
  }
  return t;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface IntegratedAnalysisOutput {
  fundamental_summary: string;
  news_summary: string;
  bull_case: string[];
  bear_case: string[];
  committee_summary: string;
}

// ---------------------------------------------------------------------------
// BATCH analyst — analyzes ALL top stocks in a SINGLE LLM call
// Reduces token usage by ~5-6x compared to per-stock calls
// ---------------------------------------------------------------------------
export class IntegratedAnalystAgent {

  // Single-stock wrapper (calls batch internally with array of 1)
  async analyzeIntegrated(
    ticker: string,
    name: string,
    scores: any,
    metrics: any,
    newsTitles: string[],
    classification: string
  ): Promise<IntegratedAnalysisOutput> {
    const results = await this.analyzeBatch([
      { ticker, name, scores, metrics, newsTitles, classification }
    ]);
    return results[0];
  }

  // -------------------------------------------------------------------------
  // BATCH: analyze N stocks in ONE LLM request
  // -------------------------------------------------------------------------
  async analyzeBatch(
    stocks: Array<{
      ticker: string;
      name: string;
      scores: any;
      metrics: any;
      newsTitles: string[];
      classification: string;
    }>
  ): Promise<IntegratedAnalysisOutput[]> {

    // Build compact per-stock summary (minimise input tokens)
    const compactList = stocks.map((s, i) => {
      const sc = s.scores;
      const m  = s.metrics;
      const news = s.newsTitles.slice(0, 2).join(" | ") || "No news";
      return (
        `[${i + 1}]${s.ticker} ${s.classification} ` +
        `T:${Math.round(sc.technical)} F:${Math.round(sc.flow)} ` +
        `Fn:${Math.round(sc.fundamental)} N:${Math.round(sc.news)} R:${Math.round(sc.risk)} ` +
        `ROE:${m.roe ?? "?"} DER:${m.der ?? "?"} PER:${m.pe_ratio ?? "?"} PBV:${m.pb_ratio ?? "?"} ` +
        `News:"${news}"`
      );
    }).join("\n");

    // Compact system prompt — short but precise
    const systemPrompt =
      `Analis investasi IDX. Jawab HANYA JSON array (${stocks.length} elemen), urutan sama dengan input.\n` +
      `Setiap elemen: {"fundamental_summary":"1 kalimat","news_summary":"1 kalimat","bull_case":["poin1","poin2"],"bear_case":["poin1","poin2"],"committee_summary":"1 kalimat"}\n` +
      `Bahasa Indonesia. Tanpa komentar, tanpa markdown.`;

    try {
      const raw = await askLLM(systemPrompt, compactList, 0.2);
      let content = stripCodeBlock(raw).trim();

      // Sometimes model wraps in extra object — extract array
      if (!content.startsWith("[")) {
        const match = content.match(/\[[\s\S]*\]/);
        if (match) content = match[0];
      }

      const parsed: any[] = JSON.parse(content);

      return stocks.map((s, i) => {
        const p = parsed[i] || {};
        return this._normalize(p, s.ticker, s.classification);
      });

    } catch (e) {
      console.warn(`[Committee] Batch LLM failed, using rule-based fallback:`, e);
      return stocks.map((s) => this._fallback(s.ticker, s.scores, s.classification));
    }
  }

  // -------------------------------------------------------------------------
  // Normalize & validate a single parsed entry
  // -------------------------------------------------------------------------
  private _normalize(p: any, ticker: string, classification: string): IntegratedAnalysisOutput {
    return {
      fundamental_summary:
        typeof p.fundamental_summary === "string" && p.fundamental_summary.length > 5
          ? p.fundamental_summary
          : `Kondisi fundamental ${ticker} dalam evaluasi lebih lanjut.`,
      news_summary:
        typeof p.news_summary === "string" && p.news_summary.length > 5
          ? p.news_summary
          : "Sentimen berita netral.",
      bull_case: Array.isArray(p.bull_case) && p.bull_case.length > 0
        ? p.bull_case.slice(0, 2)
        : ["Valuasi menarik.", "Momentum teknikal positif."],
      bear_case: Array.isArray(p.bear_case) && p.bear_case.length > 0
        ? p.bear_case.slice(0, 2)
        : ["Volatilitas pasar perlu diwaspadai.", "Risiko profit taking jangka pendek."],
      committee_summary:
        typeof p.committee_summary === "string" && p.committee_summary.length > 5
          ? p.committee_summary
          : `Komite merekomendasikan ${classification} untuk ${ticker}.`,
    };
  }

  // -------------------------------------------------------------------------
  // Pure rule-based fallback (0 tokens)
  // -------------------------------------------------------------------------
  private _fallback(ticker: string, scores: any, classification: string): IntegratedAnalysisOutput {
    const t = Math.round(scores.technical ?? 50);
    const f = Math.round(scores.flow ?? 50);
    const fn = Math.round(scores.fundamental ?? 50);
    const r = Math.round(scores.risk ?? 50);

    const bull: string[] = [];
    const bear: string[] = [];

    if (t >= 65) bull.push("Indikator teknikal menunjukkan tren kenaikan yang kuat.");
    if (f >= 65) bull.push("Akumulasi volume beli dari pelaku pasar besar terdeteksi.");
    if (fn >= 65) bull.push("Fundamental perusahaan solid dengan profitabilitas stabil.");
    if (bull.length === 0) bull.push("Valuasi relatif menarik dibanding rata-rata sektor.", "Potensi rebound dari level support historis.");

    if (r >= 65) bear.push("Volatilitas tinggi meningkatkan risiko drawdown mendadak.");
    if (t < 45) bear.push("Harga di bawah EMA utama — tren jangka pendek masih lemah.");
    if (bear.length === 0) bear.push("Sentimen pasar yang lesu dapat membatasi kenaikan harga.", "Risiko profit taking setelah kenaikan beberapa hari.");

    const classLabel: Record<string, string> = {
      INTRADAY: "INTRADAY — manfaatkan momentum harian.",
      SWING: "SWING — konfirmasi breakout sebelum entry.",
      LONGTERM: "LONGTERM — akumulasi bertahap pada harga dips.",
      AVOID: "AVOID — tunggu konfirmasi sinyal lebih jelas.",
    };

    return {
      fundamental_summary: fn >= 60
        ? `Fundamental ${ticker} cukup sehat dengan pertumbuhan yang terjaga.`
        : `Fundamental ${ticker} perlu dicermati lebih lanjut sebelum investasi.`,
      news_summary: "Sentimen berita netral dengan tidak ada katalis signifikan.",
      bull_case: bull.slice(0, 2),
      bear_case: bear.slice(0, 2),
      committee_summary: `Rekomendasi komite untuk ${ticker}: ${classLabel[classification] ?? "Pantau terus perkembangannya."}`,
    };
  }
}

// ---------------------------------------------------------------------------
// Legacy agents kept for backward compatibility (not used by pipeline anymore)
// ---------------------------------------------------------------------------
export class BullAnalystAgent {
  async generateBullCase(ticker: string, data: any): Promise<string[]> {
    const reasons: string[] = [];
    if ((data.technical?.score ?? 50) > 60) reasons.push("Indikator teknikal menunjukkan tren kenaikan (uptrend) yang kuat didukung oleh EMA.");
    if ((data.flow?.score ?? 50) > 60) reasons.push("Money flow mendeteksi akumulasi volume beli dari pelaku pasar besar.");
    if ((data.fundamental?.score ?? 50) > 60) reasons.push("Fundamental perusahaan kokoh dengan profitabilitas stabil dan utang terkendali.");
    return reasons.length > 0 ? reasons : [`Harga ${ticker} stabil di atas level support historis.`, "Valuasi saat ini relatif menarik dibanding rata-rata industri."];
  }
}

export class BearAnalystAgent {
  async generateBearCase(ticker: string, data: any): Promise<string[]> {
    const reasons: string[] = [];
    if ((data.risk?.score ?? 50) > 60) reasons.push("Volatilitas harian cukup tinggi, meningkatkan risiko drawdown mendadak.");
    if ((data.technical?.score ?? 50) < 40) reasons.push("Harga di bawah EMA utama — tren bearish jangka pendek.");
    return reasons.length > 0 ? reasons : ["Sentimen pasar kurang bergairah, membatasi ruang kenaikan.", "Risiko aksi profit taking setelah kenaikan beberapa hari terakhir."];
  }
}

export class CommitteeAgent {
  async deliberate(ticker: string, data: any, weights: Record<string, number>): Promise<{
    opportunity_score: number;
    confidence_score: number;
    classification: string;
    summary: string;
  }> {
    const t = data.technical?.score ?? 50;
    const f = data.flow?.score ?? 50;
    const n = data.news?.score ?? 50;
    const fn = data.fundamental?.score ?? 50;
    const r = data.risk?.score ?? 50;
    const m = data.market_regime_score ?? 60;

    const opp = t * (weights.technical ?? 0.25) + f * (weights.flow ?? 0.35) + n * (weights.news ?? 0.20) + fn * (weights.fundamental ?? 0.10) + m * (weights.market ?? 0.10);
    const opportunity_score = Math.max(0, Math.min(100, opp));

    let classification = "AVOID";
    if (opportunity_score < 40 || r > 70) classification = "AVOID";
    else if (fn >= 70 && r < 45) classification = "LONGTERM";
    else if (t >= 65 && f >= 60) classification = "SWING";
    else if (f >= 70 && t >= 60) classification = "INTRADAY";
    else {
      const max = Math.max(t, fn, f);
      if (max === fn && fn > 50) classification = "LONGTERM";
      else if (max === t && t > 50) classification = "SWING";
      else if (max === f && f > 50) classification = "INTRADAY";
    }

    const std = (Math.abs(t - f) + Math.abs(f - fn)) / 2;
    const confidence_score = Math.max(10, Math.min(100, 100 - r * 0.4 - std * 0.3));

    return {
      opportunity_score: Math.round(opportunity_score * 100) / 100,
      confidence_score: Math.round(confidence_score * 100) / 100,
      classification,
      summary: `Skor peluang ${Math.round(opportunity_score)} untuk ${ticker} — rekomendasi ${classification}.`,
    };
  }
}
