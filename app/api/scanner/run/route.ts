import { NextResponse } from "next/server";
import { pipeline } from "@/lib/agents/pipeline";
import { supabase } from "@/lib/supabase";

export async function GET(request: Request) {
  return POST(request);
}

export async function POST(request: Request) {
  try {
    let weights = { flow: 0.35, technical: 0.25, news: 0.20, fundamental: 0.10, market: 0.10 };
    try {
      if (request.method === "POST") {
        const body = await request.json();
        if (body) weights = { ...weights, ...body };
      }
    } catch {
      // Body empty, use defaults
    }

    // Helper to update progress status in Supabase
    const updateStatus = async (progress: number, message: string, isRunning: boolean) => {
      try {
        await supabase
          .from("scan_status")
          .upsert({
            id: 1, // Single status tracking row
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

    // Trigger pipeline in background without awaiting to prevent HTTP timeout
    (async () => {
      try {
        console.log("Starting background market scan...");
        await updateStatus(0, "Scanning market universe...", true);
        
        const startTime = Date.now();
        const results = await pipeline.runPipeline(weights, async (pct, msg) => {
          console.log(`Scan Progress [${pct}%]: ${msg}`);
          await updateStatus(pct, msg, pct < 100);
        });
        
        const scanDurationSec = Math.round((Date.now() - startTime) / 1000);
        console.log("Background market scan completed successfully.");

        // Fetch regime or general market status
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

        // Send Telegram scan-completion alert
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
          console.error("Failed to send Telegram notifications:", teleErr);
        }
      } catch (scanErr: any) {
        console.error("Background scanner pipeline failed:", scanErr);
        await updateStatus(0, `Failed: ${scanErr.message || scanErr}`, false);
      }
    })();

    return NextResponse.json({
      message: "Scan started successfully in the background. Check progress on Dashboard."
    });
  } catch (err: any) {
    console.error("Scanner route failure:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
export const dynamic = "force-dynamic";
