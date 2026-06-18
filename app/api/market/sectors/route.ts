import { NextResponse } from "next/server";
import yahooFinance from "@/lib/yahoo";


export async function GET() {
  try {
    const sector_representatives: Record<string, string[]> = {
      "Banking": ["BBCA.JK", "BBRI.JK"],
      "Technology": ["GOTO.JK", "EMTK.JK"],
      "Consumer Goods": ["UNVR.JK", "ICBP.JK"],
      "Energy": ["PGAS.JK", "AKRA.JK"],
      "Mining": ["ANTM.JK", "PTBA.JK"],
      "Telecommunications": ["TLKM.JK", "EXCL.JK"],
      "Automotive": ["ASII.JK", "SMSM.JK"],
      "Property": ["BSDE.JK", "CTRA.JK"],
      "Healthcare": ["KLBF.JK", "MIKA.JK"],
      "Basic Materials": ["SMGR.JK", "TPIA.JK"],
    };

    const results = await Promise.all(
      Object.entries(sector_representatives).map(async ([sector, tickers]) => {
        let returnsSum = 0;
        let count = 0;

        for (const t of tickers) {
          try {
            const quote = await yahooFinance.quote(t);
            if (quote && quote.regularMarketChangePercent !== undefined) {
              returnsSum += quote.regularMarketChangePercent;
              count++;
            }
          } catch (err) {
            // ignore bad ticker
          }
        }

        const avg_return = count > 0 ? returnsSum / count : 0.0;
        return {
          sector,
          return_1m_pct: Math.round(avg_return * 100) / 100,
          stocks_count: tickers.length,
          sentiment: avg_return >= 0 ? "POSITIVE" : "NEGATIVE"
        };
      })
    );

    // Sort descending by return
    results.sort((a, b) => b.return_1m_pct - a.return_1m_pct);

    return NextResponse.json(results);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
