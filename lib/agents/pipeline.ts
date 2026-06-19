import yahooFinance from "../yahoo";
import { supabase } from "../supabase";
import { MarketScannerAgent, ScanResult } from "./scanner";
import { TechnicalAnalystAgent } from "./technical";
import { FlowAnalystAgent } from "./flow";
import { RiskAnalystAgent } from "./risk";
import { FundamentalAnalystAgent } from "./fundamental";
import { NewsAnalystAgent, ScanTimeframe } from "./news";
import { SentimentAnalystAgent } from "./sentiment";
import { IntegratedAnalystAgent } from "./committee";
import { EMA } from "technicalindicators";
import { BandarlogiAnalystAgent } from "./bandar";
import { fetchLocalNews } from "../local_news";
import { fetchForeignFlow } from "./flow";
import { fetchIDXForeignFlow, getTickerForeignSignal, ForeignFlowData } from "../idx_scraper";
import { SectorRotationAgent, SectorData } from "./sector";
import { SocialScraperAgent } from "./social_scraper";

export interface PipelineResult {
  ticker: string;
  name: string;
  sector: string;
  scores: {
    opportunity: number;
    confidence: number;
    technical: number;
    flow: number;
    news: number;
    fundamental: number;
    risk: number;
    market: number;
  };
  classification: string;
  ai_summary: string;
  bull_case: string[];
  bear_case: string[];
  raw_data: any;
}

// ---------------------------------------------------------------------------
// Timeframe-specific scoring weights
// ---------------------------------------------------------------------------
const TIMEFRAME_WEIGHTS: Record<ScanTimeframe, Record<string, number>> = {
  INTRADAY: { technical: 0.35, flow: 0.35, fundamental: 0.05, news: 0.15, market: 0.10 },
  SWING:    { technical: 0.35, flow: 0.25, fundamental: 0.15, news: 0.15, market: 0.10 },
  LONGTERM: { technical: 0.15, flow: 0.10, fundamental: 0.40, news: 0.20, market: 0.15 },
  GENERAL:  { technical: 0.30, flow: 0.30, fundamental: 0.15, news: 0.15, market: 0.10 },
};

// ---------------------------------------------------------------------------
// Timeframe-specific pass thresholds
// ---------------------------------------------------------------------------
interface TimeframeThreshold {
  min_opp_score: number;
  min_t_score:   number;
  min_f_score:   number;
  min_fund_score: number;
  max_risk_score: number;
  require_foreign_buy: boolean;
  min_liquidity: string[]; // acceptable grades
}

const TIMEFRAME_THRESHOLDS: Record<ScanTimeframe, TimeframeThreshold> = {
  INTRADAY: {
    min_opp_score:       60,
    min_t_score:         58,
    min_f_score:         62,
    min_fund_score:      35,
    max_risk_score:      65,
    require_foreign_buy: false,
    min_liquidity:       ["A", "B"],
  },
  SWING: {
    min_opp_score:       52,
    min_t_score:         60,
    min_f_score:         52,
    min_fund_score:      45,
    max_risk_score:      68,
    require_foreign_buy: false,
    min_liquidity:       ["A", "B", "C"],
  },
  LONGTERM: {
    min_opp_score:       48,
    min_t_score:         40,
    min_f_score:         35,
    min_fund_score:      62,
    max_risk_score:      55,
    require_foreign_buy: false,
    min_liquidity:       ["A", "B"],
  },
  GENERAL: {
    min_opp_score:       38,
    min_t_score:         45,
    min_f_score:         45,
    min_fund_score:      35,
    max_risk_score:      72,
    require_foreign_buy: false,
    min_liquidity:       ["A", "B", "C"],
  },
};

export class AgentPipeline {
  private scanner           = new MarketScannerAgent();
  private techAnalyst       = new TechnicalAnalystAgent();
  private flowAnalyst       = new FlowAnalystAgent();
  private riskAnalyst       = new RiskAnalystAgent();
  private fundAnalyst       = new FundamentalAnalystAgent();
  private newsAnalyst       = new NewsAnalystAgent();
  private integratedAnalyst = new IntegratedAnalystAgent();
  private bandarAnalyst     = new BandarlogiAnalystAgent();
  private sentimentAnalyst  = new SentimentAnalystAgent();
  private sectorAgent       = new SectorRotationAgent();
  private socialScraper     = new SocialScraperAgent();

  // -------------------------------------------------------------------------
  // computeMathScores — now TIMEFRAME-AWARE
  // Each timeframe uses different weights, scoring depth, and pass thresholds
  // -------------------------------------------------------------------------
  private async computeMathScores(
    scan: ScanResult,
    timeframe: ScanTimeframe,
    m_score: number,
    sectorScores: Record<string, { momentum_score: number; rotation_phase: string; rs_vs_ihsg_1m: number }>,
    idxForeignFlow: ForeignFlowData | null,
    ihsg1wReturn?: number,
    ihsg1mReturn?: number,
    isMarketBreadthWeak?: boolean,
    ihsgPrices?: number[]
  ) {
    const { ticker, name, prices, highs, lows, volumes } = scan;

    const cleanTicker      = ticker.replace(".JK", "").toUpperCase();
    const cleanCompanyName = name.replace(/(Persero)|(Tbk)|\./gi, "").trim();
    const nameWords        = cleanCompanyName.split(" ").filter((w) => w.length > 2);

    // Fetch all needed modules including balanceSheetHistory for ROIC
    const quoteSummaryModules = ["financialData", "earnings", "defaultKeyStatistics", "cashflowStatementHistory", "incomeStatementHistory", "balanceSheetHistory"];

    // ✅ Step 1: Run Yahoo + local news in parallel (fast, no Telegram yet)
    const [quoteSummary, searchResults, localNews] = await Promise.all([
      yahooFinance.quoteSummary(ticker, { modules: quoteSummaryModules }).catch(() => null),
      yahooFinance.search(ticker).catch(() => null),
      fetchLocalNews(ticker, name).catch(() => []),
    ]);

    // Filter Yahoo articles relevant to this stock
    const yahooArticles = (searchResults?.news || []).filter((art: any) => {
      const t = (art.title || "").toLowerCase();
      return (
        t.includes(cleanTicker.toLowerCase()) ||
        nameWords.some((w) => t.includes(w.toLowerCase()))
      );
    });

    // For INTRADAY: prefer fresh news (last 2 days); LONGTERM: longer window is ok
    // Attach weight to Yahoo articles
    const formattedYahooArticles = yahooArticles.map((art: any) => ({
      title:     art.title,
      summary:   art.publisher || "",
      publisher: art.publisher || "Yahoo",
      source:    "yahoo",
      url:       art.link,
      weight:    0.7, // Yahoo credibility weight
    }));

    // ✅ Skip social scraping if we already have enough articles
    const existingCount = (localNews?.length ?? 0) + formattedYahooArticles.length;
    let socialPosts: any[] = [];
    if (existingCount < 3) {
      socialPosts = await this.socialScraper.scrape(ticker, name).catch(() => []);
    } else {
      console.log(`[Pipeline:${timeframe}] ⚡ Skipped social scraping for ${ticker} (${existingCount} articles)`);
    }

    // Merge: local (weighted) + social + Yahoo (weighted)
    const socialArticles = this.socialScraper.toArticles(socialPosts);
    const combinedNews   = [...localNews, ...socialArticles, ...formattedYahooArticles];

    if (socialPosts.length > 0) {
      console.log(`[Pipeline:${timeframe}] Social: ${socialPosts.length} posts for ${ticker}`);
    }

    // ── IDX Foreign Flow ────────────────────────────────────────────────────
    let foreignFlow: { signal: "BUY" | "SELL" | "NEUTRAL" | "UNKNOWN"; net_buy: number | null } = {
      signal: "UNKNOWN",
      net_buy: null,
    };
    if (idxForeignFlow) {
      const idxFlow = getTickerForeignSignal(idxForeignFlow, ticker);
      if (idxFlow.signal !== "UNKNOWN") {
        foreignFlow = { net_buy: idxFlow.net_buy, signal: idxFlow.signal };
      }
    }
    if (foreignFlow.signal === "UNKNOWN") {
      try {
        const avgDailyValue =
          prices.slice(-20).reduce((sum, p, i) => sum + p * volumes[i], 0) / Math.min(20, prices.length);
        
        // Calculate CMF & OBV Proxy
        let mfMultiplierSum = 0, volumeSum = 0;
        for (let i = Math.max(0, prices.length - 20); i < prices.length; i++) {
          const h = highs[i], l = lows[i], c = prices[i], v = volumes[i];
          const multiplier = h - l > 0 ? ((c - l) - (h - c)) / (h - l) : 0;
          mfMultiplierSum += multiplier * v;
          volumeSum += v;
        }
        const cmf = volumeSum > 0 ? mfMultiplierSum / volumeSum : 0;

        let obv = 0;
        const obvValues: number[] = [];
        for (let i = 0; i < prices.length; i++) {
          if (i === 0) {
            obv = 0;
          } else {
            if (prices[i] > prices[i-1]) {
              obv += volumes[i];
            } else if (prices[i] < prices[i-1]) {
              obv -= volumes[i];
            }
          }
          obvValues.push(obv);
        }
        const obv_latest = obvValues[obvValues.length - 1] ?? 0;
        const obv_prev5  = obvValues[obvValues.length - 6] ?? obv_latest;
        const obv_trend = obv_latest > obv_prev5 ? "UP" : "DOWN";

        let signal: "BUY" | "SELL" | "NEUTRAL" = "NEUTRAL";
        let net_buy = 0;

        if (cmf > 0.08 && obv_trend === "UP") {
          signal = "BUY";
          net_buy = avgDailyValue * cmf * 0.5;
        } else if (cmf < -0.08 && obv_trend === "DOWN") {
          signal = "SELL";
          net_buy = avgDailyValue * cmf * 0.5;
        } else {
          signal = "NEUTRAL";
          net_buy = 0;
        }

        foreignFlow = { net_buy, signal };
        console.log(`[Pipeline:${timeframe}] Proxy flow for ${ticker}: CMF=${cmf.toFixed(3)}, OBV Trend=${obv_trend} -> ${signal}`);
      } catch (err) {
        console.warn(`[Pipeline:${timeframe}] Proxy flow fallback failed for ${ticker}:`, err);
      }
    }

    // ── Financial metrics ────────────────────────────────────────────────────
    const fundInfo = {
      pe_ratio:   quoteSummary?.defaultKeyStatistics?.trailingPE,
      pb_ratio:   quoteSummary?.defaultKeyStatistics?.priceToBook,
      market_cap: quoteSummary?.financialData?.marketCap,
    };
    const financials = {
      revenueGrowth:       quoteSummary?.financialData?.revenueGrowth,
      earningsGrowth:      quoteSummary?.earnings?.earningsChart?.quarterly?.[0]?.growth,
      returnOnEquity:      quoteSummary?.defaultKeyStatistics?.returnOnEquity,
      debtToEquity:        quoteSummary?.financialData?.debtToEquity,
      cfo:                 quoteSummary?.cashflowStatementHistory?.cashflowStatements?.[0]?.operatingCashflow?.raw ?? null,
      netIncome:           quoteSummary?.incomeStatementHistory?.incomeStatementHistory?.[0]?.netIncome?.raw ?? null,
      totalAssets:         quoteSummary?.balanceSheetHistory?.balanceSheetStatements?.[0]?.totalAssets?.raw ?? null,
      currentLiabilities:  quoteSummary?.balanceSheetHistory?.balanceSheetStatements?.[0]?.totalCurrentLiabilities?.raw ?? null,
      cash:                quoteSummary?.balanceSheetHistory?.balanceSheetStatements?.[0]?.cash?.raw ?? quoteSummary?.financialData?.totalCash?.raw ?? null,
      operatingIncome:     quoteSummary?.incomeStatementHistory?.incomeStatementHistory?.[0]?.operatingIncome?.raw ?? null,
      capex:               quoteSummary?.cashflowStatementHistory?.cashflowStatements?.[0]?.capitalExpenditures?.raw ?? null,
    };

    // ── INTRADAY: fetch & check hourly chart upfront ─────────────────────────
    let hourlyAnalysis: any = null;
    if (timeframe === "INTRADAY") {
      hourlyAnalysis = await this.getIntradayHourlyAnalysis(ticker);
      if (!hourlyAnalysis || hourlyAnalysis.score < 55) {
        // Early exit for INTRADAY — no point computing all scores if hourly fails
        return null;
      }
    }

    // ── All analysts (pure math, 0 LLM calls) ───────────────────────────────
    const techResult   = this.techAnalyst.analyze(ticker, prices, highs, lows, volumes, ihsg1wReturn, ihsg1mReturn);
    const flowResult   = this.flowAnalyst.analyze(ticker, prices, highs, lows, volumes, foreignFlow.net_buy, foreignFlow.signal as any);
    const bandarResult = this.bandarAnalyst.analyze(ticker, prices, highs, lows, volumes, foreignFlow.signal as any);
    const riskResult   = this.riskAnalyst.analyze(ticker, prices, highs, lows, volumes, ihsgPrices);

    const fundResult      = await this.fundAnalyst.analyze(ticker, name, fundInfo, financials, { skipLLM: true });
    const newsResult      = await this.newsAnalyst.analyze(ticker, name, combinedNews, { skipLLM: true, timeframe });
    const sentimentResult = this.sentimentAnalyst.analyze(ticker, combinedNews);

    let t_score    = techResult.score  ?? 50;

    // Blend hourly technical score for INTRADAY
    if (timeframe === "INTRADAY" && hourlyAnalysis) {
      t_score = Math.round((techResult.score * 0.4 + hourlyAnalysis.score * 0.6) * 10) / 10;
    }

    const f_score    = Math.round(((flowResult.score ?? 50) * 0.65 + bandarResult.score * 0.35) * 10) / 10;
    const n_score    = newsResult.score  ?? 50;
    const fund_score = fundResult.score  ?? 50;
    const r_score    = riskResult.score  ?? 50;

    // ── Timeframe-specific opportunity score ─────────────────────────────────
    const weights   = TIMEFRAME_WEIGHTS[timeframe];
    let opp_score   =
      t_score    * (weights.technical    ?? 0.30) +
      f_score    * (weights.flow         ?? 0.30) +
      n_score    * (weights.news         ?? 0.15) +
      fund_score * (weights.fundamental  ?? 0.15) +
      m_score    * (weights.market       ?? 0.10);

    // ── Sentiment hype modifier ──────────────────────────────────────────────
    if      (sentimentResult.label === "BULLISH_HYPE")  opp_score += 5;
    else if (sentimentResult.label === "BEARISH_HYPE")  opp_score -= 5;
    else if (sentimentResult.label === "BULLISH")        opp_score += 2;
    else if (sentimentResult.label === "BEARISH")        opp_score -= 2;

    // ── Liquidity grade bonus ────────────────────────────────────────────────
    const liqGrade = scan.liquidity_grade ?? "C";
    if (liqGrade === "A")      opp_score += 4;
    else if (liqGrade === "B") opp_score += 2;

    // ── Sector rotation RS-weighted adjustment ───────────────────────────────
    if (scan.sector && sectorScores[scan.sector]) {
      const sd = sectorScores[scan.sector];
      const rsStrength = Math.min(Math.abs(sd.rs_vs_ihsg_1m) / 3, 1);
      if      (sd.rotation_phase === "LEADING")   opp_score += 6 + rsStrength * 6;
      else if (sd.rotation_phase === "IMPROVING") opp_score += 2 + rsStrength * 4;
      else if (sd.rotation_phase === "WEAKENING") opp_score -= 2 + rsStrength * 4;
      else if (sd.rotation_phase === "LAGGING")   opp_score -= 6 + rsStrength * 6;
    }

    const opportunity_score = Math.max(0, Math.min(100, opp_score));

    // ── Timeframe-specific pass/fail gate ─────────────────────────────────────
    const thresh = TIMEFRAME_THRESHOLDS[timeframe];
    const liquidityOk = thresh.min_liquidity.includes(liqGrade);
    const foreignBull = foreignFlow.signal === "BUY";
    const foreignBear = foreignFlow.signal === "SELL";

    let passesGate = true;
    if (opportunity_score < thresh.min_opp_score) passesGate = false;
    if (t_score    < thresh.min_t_score)           passesGate = false;
    if (f_score    < thresh.min_f_score)           passesGate = false;
    if (fund_score < thresh.min_fund_score)        passesGate = false;
    if (r_score    > thresh.max_risk_score)        passesGate = false;
    if (!liquidityOk)                              passesGate = false;
    if (thresh.require_foreign_buy && !foreignBull) passesGate = false;

    // INTRADAY: extra gate — foreign must not be strongly selling
    if (timeframe === "INTRADAY" && foreignBear && opportunity_score < 80) passesGate = false;

    // SWING: require at least moderate ADX trend
    if (timeframe === "SWING") {
      const trendStrength = (techResult.indicators as any).trend_strength ?? "WEAK";
      if (trendStrength === "SIDEWAYS" || trendStrength === "WEAK") passesGate = false;
    }

    // Market breadth: demote INTRADAY/SWING if market is broadly weak
    if (isMarketBreadthWeak && (timeframe === "INTRADAY" || timeframe === "SWING")) {
      if (opportunity_score < 80) passesGate = false;
    }

    if (!passesGate) return null;

    // ── Confidence: lower when analysts diverge ──────────────────────────────
    const std       = (Math.abs(t_score - f_score) + Math.abs(f_score - fund_score)) / 2;
    const confidence = Math.max(10, Math.min(100, 100 - r_score * 0.4 - std * 0.3));

    // ── ATR-based TP / SL ────────────────────────────────────────────────────
    const latestPrice = prices[prices.length - 1];
    const atr         = techResult.indicators.atr ?? 0;

    // TP/SL multipliers differ per timeframe
    const tpMult = timeframe === "INTRADAY" ? 1.5 : timeframe === "SWING" ? 2.0 : 3.0;
    const slMult = timeframe === "INTRADAY" ? 0.8 : timeframe === "SWING" ? 1.5 : 2.0;

    const targetPrice = atr > 0 ? Math.round(latestPrice + tpMult * atr) : null;
    const stopLoss    = atr > 0 ? Math.round(latestPrice - slMult * atr) : null;

    return {
      ticker, name, sector: scan.sector,
      scores: {
        opportunity: opportunity_score,
        confidence,
        technical:   t_score,
        flow:        f_score,
        news:        n_score,
        fundamental: fund_score,
        risk:        r_score,
        market:      m_score,
      },
      classification: timeframe, // classification IS the timeframe
      newsTitles:  combinedNews.slice(0, 2).map((a: any) => a.title),
      fundMetrics: fundResult.metrics,
      raw_data: {
        technical: {
          ...techResult.indicators,
          price:           latestPrice,
          high:            highs[highs.length - 1],
          low:             lows[lows.length - 1],
          volume:          volumes[volumes.length - 1],
          target_price:    targetPrice,
          stop_loss:       stopLoss,
          liquidity_grade: liqGrade,
          hourly_analysis: hourlyAnalysis,
        },
        fundamental: { ...fundResult.metrics },
        flow: {
          ...flowResult.metrics,
          bandar_score:    bandarResult.score,
          bandar_status:   bandarResult.status,
          bandar_summary:  bandarResult.summary,
          is_simulated:    bandarResult.is_simulated,
          broker_summary:  bandarResult.metrics,
          foreign_net_buy: foreignFlow.net_buy,
          foreign_signal:  foreignFlow.signal,
        },
        risk:      riskResult.metrics,
        news:      { articles: newsResult.articles },
        sentiment: {
          score:          sentimentResult.score,
          label:          sentimentResult.label,
          hype_score:     sentimentResult.hype_score,
          momentum_score: sentimentResult.momentum_score,
          signals:        sentimentResult.signals,
          article_count:  sentimentResult.article_count,
        },
      },
    };
  }

  // -------------------------------------------------------------------------
  // Main pipeline — Timeframe-First Architecture
  // Runs 3 parallel sub-pipelines (INTRADAY / SWING / LONGTERM) each scoring
  // candidates against timeframe-appropriate criteria, then merges best results.
  // -------------------------------------------------------------------------
  async runPipeline(
    weights: Record<string, number> = { technical: 0.30, flow: 0.30, news: 0.15, fundamental: 0.15, market: 0.10 },
    progressCallback?: (pct: number, msg: string) => Promise<void> | void
  ): Promise<PipelineResult[]> {

    if (progressCallback) await progressCallback(0, "Scanning market universe...");

    // Step 1: Fast pre-filter scanner (no LLM)
    const candidates = await this.scanner.scanAllStocks(progressCallback);

    // ✅ PARALEL: Sector rotation + IHSG + IDX flow semua sekaligus
    if (progressCallback) await progressCallback(78, "Analysing market context in parallel...");

    // Market breadth from existing candidates (sync, 0 network)
    let marketBreadthRatio = 0.5;
    if (candidates.length > 0) {
      let stocksAboveEMA = 0;
      candidates.forEach((c) => {
        if (c.prices.length >= 20) {
          const ema20Arr = EMA.calculate({ values: c.prices, period: 20 });
          const ema20    = ema20Arr[ema20Arr.length - 1] ?? c.current_price;
          if (c.current_price > ema20) stocksAboveEMA++;
        }
      });
      marketBreadthRatio = stocksAboveEMA / candidates.length;
    }
    const isMarketBreadthWeak = marketBreadthRatio < 0.35;

    // 3 network tasks in parallel
    const [sectorResult, ihsgHistory, idxFlowRaw] = await Promise.allSettled([
      this.sectorAgent.analyze(),
      yahooFinance.historical("^JKSE", {
        period1:  (() => { const d = new Date(); d.setDate(d.getDate() - 60); return d.toISOString().split("T")[0]; })(),
        period2:  new Date().toISOString().split("T")[0],
        interval: "1d",
      }),
      fetchIDXForeignFlow(),
    ]);

    // ── Process sector rotation ─────────────────────────────────────────────
    let sectorScores: Record<string, { momentum_score: number; rotation_phase: string; rs_vs_ihsg_1m: number }> = {};
    if (sectorResult.status === "fulfilled") {
      sectorResult.value.sectors.forEach((s: SectorData) => {
        sectorScores[s.sector] = {
          momentum_score: s.momentum_score,
          rotation_phase: s.rotation_phase,
          rs_vs_ihsg_1m:  s.rs_vs_ihsg_1m,
        };
      });
      console.log(`[Pipeline] Sector — Leading: ${sectorResult.value.leading_sectors.join(", ")}`);
    } else {
      console.warn("[Pipeline] Sector rotation failed:", sectorResult.reason);
    }

    // ── Process IHSG regime ─────────────────────────────────────────────────
    let m_score     = 60;
    let ihsg1wReturn = 0;
    let ihsg1mReturn = 0;
    let ihsgPrices: number[] = [];
    if (ihsgHistory.status === "fulfilled") {
      try {
        const history    = ihsgHistory.value as any[];
        if (history && history.length >= 21) {
          ihsgPrices  = history.map((h: any) => h.close).filter((v: any): v is number => typeof v === "number");
          const latestPrice = ihsgPrices[ihsgPrices.length - 1];
          const ema20Arr    = EMA.calculate({ values: ihsgPrices, period: 20 });
          const ema50Arr    = EMA.calculate({ values: ihsgPrices, period: Math.min(50, ihsgPrices.length - 1) });
          const ema20       = ema20Arr[ema20Arr.length - 1] ?? latestPrice;
          const ema50       = ema50Arr[ema50Arr.length - 1] ?? latestPrice;

          if      (latestPrice > ema20 && ema20 > ema50) m_score = 85;
          else if (latestPrice < ema20 && ema20 < ema50) m_score = 25;
          else                                            m_score = 55;

          if (ihsgPrices.length >= 21) {
            ihsg1wReturn = (ihsgPrices[ihsgPrices.length - 1] - ihsgPrices[ihsgPrices.length - 6])  / ihsgPrices[ihsgPrices.length - 6];
            ihsg1mReturn = (ihsgPrices[ihsgPrices.length - 1] - ihsgPrices[ihsgPrices.length - 21]) / ihsgPrices[ihsgPrices.length - 21];
          }
        }
      } catch (err) {
        console.warn("[Pipeline] IHSG calculation error:", err);
      }
    }

    if (isMarketBreadthWeak)          m_score = Math.max(10,  m_score - 25);
    else if (marketBreadthRatio > 0.65) m_score = Math.min(100, m_score + 15);
    console.log(`[Pipeline] Breadth: ${(marketBreadthRatio * 100).toFixed(1)}% | m_score: ${m_score} | weak: ${isMarketBreadthWeak}`);

    // ── Process IDX foreign flow ─────────────────────────────────────────────
    let idxForeignFlow: ForeignFlowData | null = null;
    if (idxFlowRaw.status === "fulfilled") {
      idxForeignFlow = idxFlowRaw.value;
      if (idxForeignFlow.entries.length > 0) {
        console.log(`[Pipeline] IDX foreign flow: ${idxForeignFlow.entries.length} stocks`);
      } else {
        idxForeignFlow = null;
      }
    }

    // =========================================================================
    // Step 2: THREE PARALLEL TIMEFRAME SUB-PIPELINES
    // Each timeframe evaluates the same candidate pool with its own:
    //   • scoring weights
    //   • pass thresholds
    //   • analysis depth
    // =========================================================================
    if (progressCallback) await progressCallback(83, "Running timeframe-aware sub-pipelines in parallel...");

    // Top 20 candidates per timeframe (some may fail their specific gate)
    const TOP_N = 20;
    const topCandidates = candidates.slice(0, TOP_N);

    const scoreCandidate = (scan: ScanResult, tf: ScanTimeframe) =>
      this.computeMathScores(
        scan, tf, m_score, sectorScores, idxForeignFlow,
        ihsg1wReturn, ihsg1mReturn, isMarketBreadthWeak, ihsgPrices
      ).catch((err) => {
        console.error(`[Pipeline:${tf}] Math scores failed for ${scan.ticker}:`, err);
        return null;
      });

    // Run all 3 timeframe sub-pipelines in parallel across all top candidates
    const [intradayRaw, swingRaw, longtermRaw] = await Promise.all([
      Promise.all(topCandidates.map((s) => scoreCandidate(s, "INTRADAY"))),
      Promise.all(topCandidates.map((s) => scoreCandidate(s, "SWING"))),
      Promise.all(topCandidates.map((s) => scoreCandidate(s, "LONGTERM"))),
    ]);

    // Filter nulls (failed gate) and sort each timeframe by opportunity score
    const filterAndSort = (raw: (any | null)[]) =>
      (raw.filter(Boolean) as NonNullable<Awaited<ReturnType<typeof this.computeMathScores>>>[])
        .sort((a, b) => b.scores.opportunity - a.scores.opportunity);

    const intradayValid  = filterAndSort(intradayRaw).slice(0, 3);  // top 3 per timeframe
    const swingValid     = filterAndSort(swingRaw).slice(0, 4);     // top 4 per timeframe
    const longtermValid  = filterAndSort(longtermRaw).slice(0, 3);  // top 3 per timeframe

    console.log(`[Pipeline] Sub-pipeline results — INTRADAY: ${intradayValid.length} | SWING: ${swingValid.length} | LONGTERM: ${longtermValid.length}`);

    // Merge: INTRADAY first, then SWING, then LONGTERM
    // Remove duplicate tickers — first occurrence (highest opp_score in its timeframe) wins
    const seenTickers = new Set<string>();
    const merged: typeof intradayValid = [];

    for (const result of [...intradayValid, ...swingValid, ...longtermValid]) {
      if (!seenTickers.has(result.ticker)) {
        seenTickers.add(result.ticker);
        merged.push(result);
      }
    }

    // If we have NEUTRAL candidates (passed GENERAL threshold but no specific timeframe)
    // fill up to 10 total
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let neutral: any[] = [];
    if (merged.length < 10) {
      const generalRaw = await Promise.all(
        topCandidates
          .filter((s) => !seenTickers.has(s.ticker))
          .map((s) => scoreCandidate(s, "GENERAL"))
      );
      neutral = filterAndSort(generalRaw)
        .filter((r) => !seenTickers.has(r.ticker))
        .slice(0, 10 - merged.length)
        .map((r) => ({ ...r, classification: "NEUTRAL" as string }));
    }

    const valid = [...merged, ...neutral];

    if (valid.length === 0) {
      if (progressCallback) await progressCallback(100, "No valid candidates found.");
      return [];
    }

    // =========================================================================
    // Step 3: ONE batch LLM call for all valid candidates
    // =========================================================================
    if (progressCallback) await progressCallback(91, `AI analysis: ${valid.length} saham dalam 1 request...`);

    const batchInputs = valid.map((v) => ({
      ticker:         v.ticker,
      name:           v.name,
      scores:         v.scores,
      metrics:        v.fundMetrics,
      newsTitles:     v.newsTitles,
      classification: v.classification,
    }));

    const aiOutputs = await this.integratedAnalyst.analyzeBatch(batchInputs);

    // Step 4: Merge math + AI results and persist
    const results: PipelineResult[] = [];
    for (let i = 0; i < valid.length; i++) {
      const v  = valid[i];
      const ai = aiOutputs[i];

      const result: PipelineResult = {
        ticker:         v.ticker,
        name:           v.name,
        sector:         v.sector,
        scores:         v.scores,
        classification: v.classification,
        ai_summary:     ai.committee_summary,
        bull_case:      ai.bull_case,
        bear_case:      ai.bear_case,
        raw_data: {
          ...v.raw_data,
          fundamental: {
            ...v.raw_data.fundamental,
            summary: ai.fundamental_summary,
          },
          news: {
            articles: v.raw_data.news.articles,
            summary:  ai.news_summary,
          },
        },
      };

      results.push(result);
      await this.saveScoreToSupabase(result);
    }

    // Step 5: Log recommendations (non-blocking)
    this.logAccuracyAsync(results).catch((err) =>
      console.warn("Accuracy logging failed (non-critical):", err)
    );
    this.logRecommendationHistoryAsync(results).catch((err) =>
      console.warn("Recommendation history logging failed (non-critical):", err)
    );

    if (progressCallback) await progressCallback(100, "AI analysis complete. Results saved.");
    return results;
  }

  // -------------------------------------------------------------------------
  // Log non-AVOID results to scan_accuracy for win-rate tracking
  // -------------------------------------------------------------------------
  private async logAccuracyAsync(results: PipelineResult[]): Promise<void> {
    const today = new Date().toISOString().split("T")[0];
    const toLog = results
      .filter((r) => r.classification !== "AVOID" && r.classification !== "NEUTRAL")
      .map((r) => ({
        ticker:              r.ticker,
        classification:      r.classification,
        entry_price:         null,
        opportunity_score:   r.scores.opportunity,
        recommendation_date: today,
      }));

    if (toLog.length > 0) {
      await supabase
        .from("scan_accuracy")
        .upsert(toLog, { onConflict: "ticker,recommendation_date" });
    }

    // Fetch current prices for today's entries and update entry_price
    for (const r of results.filter((r) => r.classification !== "AVOID" && r.classification !== "NEUTRAL")) {
      try {
        const q     = await yahooFinance.quoteSummary(r.ticker, { modules: ["price"] }).catch(() => null);
        const price = q?.price?.regularMarketPrice ?? null;
        if (price) {
          await supabase
            .from("scan_accuracy")
            .update({ entry_price: price })
            .eq("ticker", r.ticker)
            .eq("recommendation_date", today);
        }
      } catch (_) {}
    }
  }

  // -------------------------------------------------------------------------
  // Log non-AVOID results to recommendation_history
  // -------------------------------------------------------------------------
  private async logRecommendationHistoryAsync(results: PipelineResult[]): Promise<void> {
    try {
      const today = new Date().toISOString().split("T")[0];
      const toLog = results
        .filter((r) => r.classification !== "AVOID")
        .map((r) => {
          const tech = r.raw_data?.technical || {};
          const flow = r.raw_data?.flow || {};
          return {
            scan_date:               today,
            ticker:                  r.ticker,
            company_name:            r.name,
            close_price:             tech.price || 0,
            opportunity_score:       r.scores.opportunity,
            technical_score:         r.scores.technical,
            flow_score:              r.scores.flow,
            fundamental_score:       r.scores.fundamental,
            risk_score:              r.scores.risk,
            news_score:              r.scores.news,
            market_score:            r.scores.market,
            relative_strength_score: Math.round((tech.relative_strength_1m || 0) * 100 * 100) / 100,
            entry_timing_score:      tech.entry_timing_score || 50,
            conviction_score:        r.scores.confidence,
            foreign_flow:            flow.foreign_signal || "NEUTRAL",
            liquidity_grade:         tech.liquidity_grade || "C",
            sector:                  r.sector || "Unknown",
            recommendation:          r.classification,
            tp:                      tech.target_price || null,
            sl:                      tech.stop_loss    || null,
            atr:                     tech.atr          || null,
            ai_summary:              r.ai_summary || "",
          };
        });

      if (toLog.length > 0) {
        const { error } = await supabase
          .from("recommendation_history")
          .upsert(toLog, { onConflict: "scan_date,ticker" });
        if (error) throw error;
        console.log(`[Pipeline] Logged ${toLog.length} recommendations to history.`);
      }
    } catch (err) {
      console.warn("Failed to log to recommendation_history:", err);
    }
  }

  // -------------------------------------------------------------------------
  // Persist to Supabase
  // -------------------------------------------------------------------------
  async saveScoreToSupabase(res: PipelineResult) {
    try {
      const today = new Date().toISOString().split("T")[0];

      const { data: stockData, error: stockErr } = await supabase
        .from("stocks")
        .upsert({ ticker: res.ticker, name: res.name, sector: res.sector }, { onConflict: "ticker" })
        .select("id")
        .single();

      if (stockErr || !stockData) {
        console.error("Supabase upsert stock failed:", stockErr);
        return;
      }

      const { error: scoreErr } = await supabase
        .from("stock_scores")
        .upsert(
          {
            stock_id:          stockData.id,
            date:              today,
            opportunity_score: res.scores.opportunity,
            confidence_score:  res.scores.confidence,
            technical_score:   res.scores.technical,
            flow_score:        res.scores.flow,
            news_score:        res.scores.news,
            fundamental_score: res.scores.fundamental,
            risk_score:        res.scores.risk,
            classification:    res.classification,
            ai_summary:        res.ai_summary,
            bull_case:         res.bull_case.join("\n"),
            bear_case:         res.bear_case.join("\n"),
            technical_data:    res.raw_data.technical,
            fundamental_data:  res.raw_data.fundamental,
            flow_data:         res.raw_data.flow,
            risk_data:         res.raw_data.risk,
            news_data:         res.raw_data.news,
            sentiment_data:    res.raw_data.sentiment ?? null,
          },
          { onConflict: "stock_id,date" }
        );

      if (scoreErr) console.error("Supabase upsert score failed:", scoreErr);

      const { error: priceErr } = await supabase
        .from("stock_prices")
        .upsert(
          {
            stock_id: stockData.id,
            date:     today,
            close:    res.raw_data.technical.price,
            high:     res.raw_data.technical.high,
            low:      res.raw_data.technical.low,
            volume:   res.raw_data.technical.volume,
          },
          { onConflict: "stock_id,date" }
        );

      if (priceErr) console.error("Supabase upsert price failed:", priceErr);
    } catch (err) {
      console.error(`Supabase persistence failed for ${res.ticker}:`, err);
    }
  }

  // -------------------------------------------------------------------------
  // Hourly chart analysis for INTRADAY — calls analyzeHourly on TechnicalAnalystAgent
  // -------------------------------------------------------------------------
  private async getIntradayHourlyAnalysis(ticker: string): Promise<any | null> {
    try {
      const today       = new Date();
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(today.getDate() - 3);

      const chart1h = await yahooFinance.chart(ticker, {
        period1:  Math.floor(threeDaysAgo.getTime() / 1000),
        period2:  Math.floor(today.getTime() / 1000),
        interval: "1h",
      });

      if (!chart1h || !chart1h.quotes || chart1h.quotes.length < 5) return null;

      const hQuotes = chart1h.quotes.filter(
        (q: any) => q.close !== undefined && q.volume !== undefined && q.high !== undefined && q.low !== undefined
      );
      if (hQuotes.length < 5) return null;

      const hPrices  = hQuotes.map((q: any) => q.close);
      const hHighs   = hQuotes.map((q: any) => q.high);
      const hLows    = hQuotes.map((q: any) => q.low);
      const hVolumes = hQuotes.map((q: any) => q.volume);

      return this.techAnalyst.analyzeHourly(hPrices, hHighs, hLows, hVolumes);
    } catch (err) {
      console.warn(`Failed to analyze intraday hourly chart for ${ticker}:`, err);
      return null;
    }
  }
}

export const pipeline = new AgentPipeline();
export default pipeline;
