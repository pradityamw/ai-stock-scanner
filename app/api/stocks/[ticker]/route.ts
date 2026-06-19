import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import yahooFinance from "@/lib/yahoo";
import { fetchLocalNews } from "@/lib/local_news";


export async function GET(request: Request, { params }: { params: { ticker: string } }) {
  try {
    const rawTicker = params.ticker.toUpperCase();
    const ticker = rawTicker.endsWith(".JK") ? rawTicker : `${rawTicker}.JK`;

    // 1. Get or create Stock record in Supabase
    let { data: stock, error: stockErr } = await supabase
      .from("stocks")
      .select("*")
      .eq("ticker", ticker)
      .maybeSingle();

    let info: any = null;
    try {
      info = await yahooFinance.quote(ticker);
    } catch (err) {
      console.warn(`Failed to fetch fresh quote from yahoo-finance2 for ${ticker}:`, err);
    }

    if (!stock) {
      // Create it
      const { data: created, error: createErr } = await supabase
        .from("stocks")
        .insert({
          ticker,
          name: info?.longName || info?.shortName || rawTicker,
          sector: info?.sector || "N/A",
          industry: info?.industry || "N/A",
          market_cap: info?.marketCap || 0
        })
        .select("*")
        .single();

      if (createErr) {
        console.error("Supabase stock creation failed:", createErr);
      } else {
        stock = created;
      }
    }

    // 2. Fetch latest scores from Supabase
    let latestScore: any = null;
    if (stock) {
      const { data: score } = await supabase
        .from("stock_scores")
        .select("*")
        .eq("stock_id", stock.id)
        .order("date", { ascending: false })
        .limit(1)
        .maybeSingle();
      
      latestScore = score;
    }

    // Extract and normalize news_data
    let newsData = latestScore?.news_data ?? { articles: [] };

    // Normalization: If newsData has .articles which contains .articles (the double-nesting bug)
    if (newsData && newsData.articles && typeof newsData.articles === "object" && newsData.articles.articles) {
      newsData = {
        summary: newsData.articles.summary || "Analisis sentimen berita.",
        articles: newsData.articles.articles || []
      };
    }

    // Filter out irrelevant global articles from database scores
    if (newsData && newsData.articles) {
      let articlesList = Array.isArray(newsData.articles) ? newsData.articles : [];
      
      const cleanTicker = ticker.replace(".JK", "").toUpperCase();
      const stockName = stock?.name || info?.longName || info?.shortName || rawTicker;
      const cleanCompanyName = stockName.replace(/(Persero)|(Tbk)|\./gi, "").trim();
      const nameWords = cleanCompanyName.split(" ").filter((w: string) => w.length > 2);

      const filteredArticles = articlesList.filter((art: any) => {
        const titleLower = (art.title || "").toLowerCase();
        const mentionsTicker = titleLower.includes(cleanTicker.toLowerCase());
        const mentionsCompany = nameWords.some((word: string) => titleLower.includes(word.toLowerCase()));
        return mentionsTicker || mentionsCompany;
      });

      newsData = {
        summary: newsData.summary || "Analisis sentimen berita.",
        articles: filteredArticles
      };
    }

    // If we have fewer than 3 relevant articles, fetch live local & Yahoo news, filter, and merge them
    if (!newsData.articles || newsData.articles.length < 3) {
      try {
        const cleanTicker = ticker.replace(".JK", "").toUpperCase();
        const stockName = stock?.name || info?.longName || info?.shortName || rawTicker;
        const cleanCompanyName = stockName.replace(/(Persero)|(Tbk)|\./gi, "").trim();
        const nameWords = cleanCompanyName.split(" ").filter((w: string) => w.length > 2);

        // Fetch CNBC/Kontan local RSS and Yahoo search news in parallel
        const [searchResults, localNews] = await Promise.all([
          yahooFinance.search(ticker).catch(() => null),
          fetchLocalNews(ticker, stockName).catch(() => [])
        ]);

        const filteredYahoo = (searchResults?.news || []).filter((art: any) => {
          const titleLower = (art.title || "").toLowerCase();
          const mentionsTicker = titleLower.includes(cleanTicker.toLowerCase());
          const mentionsCompany = nameWords.some((word: string) => titleLower.includes(word.toLowerCase()));
          return mentionsTicker || mentionsCompany;
        }).map((art: any) => ({
          title: art.title,
          summary: art.publisher || "",
          publisher: art.publisher || "Yahoo",
          url: art.link
        }));

        const liveArticles = [...localNews, ...filteredYahoo];
        
        // Merge existing database articles with live fetched articles
        const combined = [...(newsData.articles || []), ...liveArticles];
        
        // Deduplicate by title
        const seen = new Set();
        const deduped = combined.filter((art: any) => {
          const key = (art.title || "").toLowerCase().trim();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        newsData = {
          summary: newsData.summary && !newsData.summary.includes("Kuba") ? newsData.summary : "Menampilkan analisis berita terhangat.",
          articles: deduped.slice(0, 5)
        };
      } catch (err) {
        console.warn(`Failed to fetch live fallback news for ${ticker}:`, err);
      }
    }

    // 3. Return combined response
    const detail = {
      ticker: stock?.ticker || ticker,
      name: stock?.name || info?.longName || info?.shortName || rawTicker,
      sector: stock?.sector || info?.sector || "N/A",
      industry: stock?.industry || info?.industry || "N/A",
      market_cap: stock?.market_cap || info?.marketCap || 0,
      current_price: info?.regularMarketPrice || info?.currentPrice || 0,
      pe_ratio: info?.trailingPE || null,
      pb_ratio: info?.priceToBook || null,
      latest_score: {
        opportunity_score: latestScore?.opportunity_score ?? 50.0,
        confidence_score:  latestScore?.confidence_score ?? 50.0,
        technical_score:   latestScore?.technical_score ?? 50.0,
        flow_score:        latestScore?.flow_score ?? 50.0,
        news_score:        latestScore?.news_score ?? 50.0,
        fundamental_score: latestScore?.fundamental_score ?? 50.0,
        risk_score:        latestScore?.risk_score ?? 50.0,
        classification:    latestScore?.classification ?? "NEUTRAL",
        ai_summary:        latestScore?.ai_summary ?? "Saham ini belum dianalisis oleh AI Agent hari ini. Silakan jalankan scanner di Dashboard untuk menganalisis.",
        bull_case:         latestScore?.bull_case ? latestScore.bull_case.split("\n") : ["Jalankan scan pasar untuk melihat poin bullish AI."],
        bear_case:         latestScore?.bear_case ? latestScore.bear_case.split("\n") : ["Jalankan scan pasar untuk melihat poin bearish AI."],
        technical_data:    latestScore?.technical_data && Object.keys(latestScore.technical_data).length > 0 ? latestScore.technical_data : {
          price: info?.regularMarketPrice || info?.currentPrice || 0,
          change_pct: info?.regularMarketChangePercent || 0,
          vwap: info?.regularMarketPrice || info?.currentPrice || 0,
          weekly_trend: "NEUTRAL",
          relative_strength_1m: 0
        },
        fundamental_data:  latestScore?.fundamental_data && Object.keys(latestScore.fundamental_data).length > 0 ? latestScore.fundamental_data : {
          pe_ratio: info?.trailingPE ? `${info.trailingPE.toFixed(1)}x` : "–",
          pb_ratio: info?.priceToBook ? `${info.priceToBook.toFixed(2)}x` : "–",
          roe: info?.returnOnEquity ? `${(info.returnOnEquity * 100).toFixed(1)}%` : "–",
          der: "N/A",
          revenue_growth: info?.revenueGrowth ? `${(info.revenueGrowth * 100).toFixed(1)}%` : "–"
        },
        flow_data:         latestScore?.flow_data ?? {},
        risk_data:         latestScore?.risk_data ?? {},
        news_data:         newsData
      }
    };

    return NextResponse.json(detail);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
