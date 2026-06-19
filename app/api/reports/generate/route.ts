import { NextResponse } from "next/server";
import { generateDailyReport } from "@/lib/reports";

/**
 * POST /api/reports/generate?report_type=PRE_MARKET
 * Generate a new daily report using the latest scan data and send Telegram alerts
 */
export async function GET(request: Request) {
  return POST(request);
}

export async function POST(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const report_type = (searchParams.get("report_type") || "PRE_MARKET") as "PRE_MARKET" | "POST_MARKET";

    if (report_type !== "PRE_MARKET" && report_type !== "POST_MARKET") {
      return NextResponse.json({ error: "Invalid report_type. Must be PRE_MARKET or POST_MARKET" }, { status: 400 });
    }

    const reportContent = await generateDailyReport(report_type);

    return NextResponse.json({
      message: `${report_type} report generated and processed successfully.`,
      report: reportContent
    }, { status: 201 });
  } catch (err: any) {
    console.error("Report generation route failure:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
