import { NextResponse } from "next/server";
import yahooFinance from "@/lib/yahoo";

export async function GET(request: Request, { params }: { params: { ticker: string } }) {
  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "3mo";
    const rawTicker = params.ticker.toUpperCase();
    const ticker = rawTicker.endsWith(".JK") ? rawTicker : `${rawTicker}.JK`;

    const startDate = new Date();
    if (period === "1mo") startDate.setDate(startDate.getDate() - 30);
    else if (period === "3mo") startDate.setDate(startDate.getDate() - 90);
    else startDate.setDate(startDate.getDate() - 365); // 1y

    const history = await yahooFinance.historical(ticker, {
      period1: startDate,
      interval: "1d"
    });

    const result = history.map((item: any) => ({
      Date: item.date.toISOString().split("T")[0],
      Open: item.open,
      High: item.high,
      Low: item.low,
      Close: item.close,
      Volume: item.volume
    }));

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
