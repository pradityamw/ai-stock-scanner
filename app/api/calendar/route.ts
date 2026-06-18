import { NextResponse } from "next/server";
import yahooFinance from "@/lib/yahoo";

export const dynamic = "force-dynamic";
export const runtime  = "nodejs";
export const maxDuration = 30;

/**
 * GET /api/calendar
 * Returns upcoming corporate events (earnings, dividends, ex-dates)
 * for a curated list of IDX blue-chip and popular stocks.
 */

const WATCH_LIST = [
  "BBCA.JK", "BBRI.JK", "BMRI.JK", "TLKM.JK", "ASII.JK",
  "GOTO.JK", "BYAN.JK", "EMTK.JK", "ICBP.JK", "UNVR.JK",
  "KLBF.JK", "SIDO.JK", "EXCL.JK", "INDF.JK", "SMGR.JK",
  "ANTM.JK", "PTBA.JK", "ADRO.JK", "INKP.JK", "TKIM.JK",
  "CPIN.JK", "JPFA.JK", "MAPI.JK", "ACE.JK",  "HERO.JK",
  "ITMG.JK", "MDKA.JK", "ESSA.JK", "MEDC.JK", "PGAS.JK",
];

export interface CorporateEvent {
  ticker: string;
  name:   string;
  type:   "EARNINGS" | "DIVIDEND" | "EX_DIVIDEND" | "SPLIT";
  date:   string; // ISO date string
  detail: string;
}

async function fetchCalendarForTicker(ticker: string): Promise<CorporateEvent[]> {
  const events: CorporateEvent[] = [];
  try {
    const summary = await yahooFinance.quoteSummary(ticker, {
      modules: ["calendarEvents", "price"]
    }).catch(() => null);

    if (!summary) return events;

    const name = summary?.price?.shortName ?? ticker.replace(".JK", "");

    // ── Earnings date ──────────────────────────────────────────────────────
    const earningsDate = summary?.calendarEvents?.earnings?.earningsDate?.[0];
    if (earningsDate) {
      const d = earningsDate instanceof Date ? earningsDate : new Date(earningsDate as any);
      if (!isNaN(d.getTime())) {
        events.push({
          ticker,
          name,
          type:   "EARNINGS",
          date:   d.toISOString().split("T")[0],
          detail: "Earnings Report"
        });
      }
    }

    // ── Dividend date ──────────────────────────────────────────────────────
    const divDate = summary?.calendarEvents?.dividendDate;
    if (divDate) {
      const d = divDate instanceof Date ? divDate : new Date(divDate as any);
      if (!isNaN(d.getTime())) {
        events.push({
          ticker,
          name,
          type:   "DIVIDEND",
          date:   d.toISOString().split("T")[0],
          detail: "Dividend Payment"
        });
      }
    }

    // ── Ex-Dividend date ───────────────────────────────────────────────────
    const exDivDate = summary?.calendarEvents?.exDividendDate;
    if (exDivDate) {
      const d = exDivDate instanceof Date ? exDivDate : new Date(exDivDate as any);
      if (!isNaN(d.getTime())) {
        events.push({
          ticker,
          name,
          type:   "EX_DIVIDEND",
          date:   d.toISOString().split("T")[0],
          detail: "Ex-Dividend Date"
        });
      }
    }

  } catch (err) {
    // Silently skip tickers that fail
  }
  return events;
}

export async function GET() {
  try {
    // Fetch in small batches to avoid rate limiting
    const BATCH_SIZE = 5;
    const allEvents: CorporateEvent[] = [];

    for (let i = 0; i < WATCH_LIST.length; i += BATCH_SIZE) {
      const batch = WATCH_LIST.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(batch.map(fetchCalendarForTicker));
      results.forEach((evts) => allEvents.push(...evts));
      if (i + BATCH_SIZE < WATCH_LIST.length) {
        await new Promise((r) => setTimeout(r, 300)); // small delay between batches
      }
    }

    // Sort by date ascending
    allEvents.sort((a, b) => a.date.localeCompare(b.date));

    // Group by month
    const grouped: Record<string, CorporateEvent[]> = {};
    for (const ev of allEvents) {
      const month = ev.date.substring(0, 7); // "YYYY-MM"
      if (!grouped[month]) grouped[month] = [];
      grouped[month].push(ev);
    }

    return NextResponse.json({
      success:  true,
      events:   allEvents,
      grouped,
      total:    allEvents.length,
      fetched_at: new Date().toISOString()
    });
  } catch (err: any) {
    console.error("[Calendar API] Error:", err);
    return NextResponse.json(
      { success: false, error: err.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
