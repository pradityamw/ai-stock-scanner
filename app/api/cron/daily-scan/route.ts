import { NextResponse } from "next/server";
import { pipeline } from "@/lib/agents/pipeline";
import { supabase } from "@/lib/supabase";

/**
 * GET /api/cron/daily-scan
 * Vercel Cron trigger to run market-wide analysis daily at 16:30 WIB (market close)
 */
export async function GET(request: Request) {
  try {
    // 1. Auth check: verify Vercel Cron Authorization header if CRON_SECRET is set
    const authHeader = request.headers.get("Authorization");
    const cronSecret = process.env.CRON_SECRET;
    
    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      console.warn("[Cron] Unauthorized cron attempt");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Default weights for cron daily scan
    const weights = { flow: 0.35, technical: 0.25, news: 0.20, fundamental: 0.10, market: 0.10 };

    // Helper to update progress status in Supabase
    const updateStatus = async (progress: number, message: string, isRunning: boolean) => {
      try {
        await supabase
          .from("scan_status")
          .upsert({
            id: 1,
            is_running: isRunning,
            progress,
            message,
            updated_at: new Date().toISOString(),
            ...(isRunning ? {} : { last_run: new Date().toISOString() })
          });
      } catch (dbErr) {
        console.error("Failed to update scan status in Supabase:", dbErr);
      }
    };

    // Run pipeline in the background to prevent Vercel HTTP timeout
    (async () => {
      try {
        console.log("[Cron] Starting scheduled market scan...");
        await updateStatus(0, "Scanning market universe...", true);
        
        const startTime = Date.now();
        const results = await pipeline.runPipeline(weights, async (pct, msg) => {
          console.log(`[Cron] Progress [${pct}%]: ${msg}`);
          await updateStatus(pct, msg, pct < 100);
        });
        
        const scanDurationSec = Math.round((Date.now() - startTime) / 1000);
        console.log("[Cron] Scheduled scan completed successfully.");

        // Fetch market regime
        let marketRegime = "NEUTRAL";
        try {
          const { data: regimeData } = await supabase
            .from("market_regime")
            .select("regime")
            .order("date", { ascending: false })
            .limit(1);
          if (regimeData && regimeData[0]) {
            marketRegime = regimeData[0].regime;
          }
        } catch (_) {}

        // Send Telegram alert
        try {
          const { sendScanCompletionAlert, sendStrongSignalAlert } = await import("@/lib/notifications");
          
          const formatResult = (r: any) => ({
            ticker: r.ticker,
            name: r.name,
            score: r.scores.opportunity,
          });

          const intraday = results.filter((r) => r.classification === "INTRADAY").map(formatResult);
          const swing = results.filter((r) => r.classification === "SWING").map(formatResult);
          const longterm = results.filter((r) => r.classification === "LONGTERM").map(formatResult);

          await sendScanCompletionAlert({
            totalCandidates: results.length,
            intraday,
            swing,
            longterm,
            scanDurationSec,
            marketRegime,
          });

          // Strong signals alert
          for (const res of results) {
            if (res.scores.opportunity >= 80) {
              await sendStrongSignalAlert(
                res.ticker,
                res.name,
                res.classification,
                res.scores.opportunity,
                res.ai_summary
              );
            }
          }
        } catch (teleErr) {
          console.error("[Cron] Failed to send Telegram notifications:", teleErr);
        }

      } catch (scanErr: any) {
        console.error("[Cron] Scheduled scanner pipeline failed:", scanErr);
        await updateStatus(0, `Failed: ${scanErr.message || scanErr}`, false);
      }
    })();

    return NextResponse.json({
      message: "Scheduled scan triggered successfully in the background."
    });
  } catch (err: any) {
    console.error("Cron scan route failure:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  return GET(request);
}

export const dynamic = "force-dynamic";
