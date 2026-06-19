import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

function jsonToCsv(items: any[]): string {
  if (items.length === 0) return "";
  const header = Object.keys(items[0]);
  const csv = [
    header.join(","), // header row
    ...items.map((row) =>
      header
        .map((fieldName) => {
          const val = row[fieldName];
          if (val === null || val === undefined) return "";
          const strVal = typeof val === "object" ? JSON.stringify(val) : String(val);
          // Escape quotes
          if (strVal.includes(",") || strVal.includes('"') || strVal.includes("\n")) {
            return `"${strVal.replace(/"/g, '""')}"`;
          }
          return strVal;
        })
        .join(",")
    ),
  ].join("\r\n");
  return csv;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") || "json";

    // Fetch resolved recommendations
    const { data: rows, error } = await supabase
      .from("recommendation_history")
      .select("*")
      .not("prediction_result", "eq", "NEUTRAL")
      .not("prediction_result", "is", null)
      .order("scan_date", { ascending: false });

    if (error) throw error;
    const history = rows || [];

    // Map to clean Machine Learning Training Dataset
    const dataset = history.map((r) => ({
      technical_score:      Number(r.technical_score),
      flow_score:           Number(r.flow_score),
      fundamental_score:    Number(r.fundamental_score),
      risk_score:           Number(r.risk_score),
      market_score:         Number(r.market_score),
      news_score:           Number(r.news_score),
      relative_strength:    Number(r.relative_strength_score) / 100, // back to ratio
      entry_timing:         Number(r.entry_timing_score),
      sector:               r.sector || "Unknown",
      liquidity:            r.liquidity_grade || "C",
      foreign_flow:         r.foreign_flow || "NEUTRAL",
      recommendation:       r.recommendation,
      return_5d:            r.return_5d !== null ? Number(r.return_5d) : null,
      return_10d:           r.return_10d !== null ? Number(r.return_10d) : null,
      return_20d:           r.return_20d !== null ? Number(r.return_20d) : null,
      prediction_result:    r.prediction_result
    }));

    if (format.toLowerCase() === "csv") {
      const csvContent = jsonToCsv(dataset);
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": "attachment; filename=ml_training_dataset.csv",
        },
      });
    }

    return NextResponse.json(dataset);
  } catch (err: any) {
    console.error("Failed to fetch learning dataset:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
