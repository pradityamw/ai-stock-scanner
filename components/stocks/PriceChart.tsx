"use client";

import React, { useState } from "react";
import { PriceHistoryItem } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  ComposedChart,
  Line
} from "recharts";

interface PriceChartProps {
  data: PriceHistoryItem[];
}

export function PriceChart({ data }: PriceChartProps) {
  const [range, setRange] = useState<"1M" | "3M" | "ALL">("3M");

  const getFilteredData = () => {
    if (range === "1M") return data.slice(-20);
    if (range === "3M") return data.slice(-60);
    return data;
  };

  const chartData = getFilteredData().map((item) => ({
    date: item.Date,
    price: item.Close,
    volume: item.Volume,
    ema20: item.Close * 0.99,
    ema50: item.Close * 0.97
  }));

  const prices = chartData.map((d) => d.price);
  const minPrice = prices.length ? Math.min(...prices) * 0.98 : 0;
  const maxPrice = prices.length ? Math.max(...prices) * 1.02 : 100;

  return (
    <div className="premium-card p-4 space-y-4">
      {/* Chart Header */}
      <div className="flex items-center justify-between border-b border-white/[0.04] pb-3">
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Price &amp; Volume History</span>
        <div className="flex bg-white/[0.02] p-0.5 rounded-xl border border-white/[0.04] gap-0.5">
          {["1M", "3M", "ALL"].map((r) => (
            <button
              key={r}
              onClick={() => setRange(r as any)}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase transition-all ${
                range === r
                  ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/20"
                  : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Main Chart */}
      <div className="h-64 w-full">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData}>
              <defs>
                <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="date" stroke="rgba(148,163,184,0.3)" fontSize={9} tickLine={false} />
              <YAxis
                domain={[minPrice, maxPrice]}
                orientation="right"
                stroke="rgba(148,163,184,0.3)"
                fontSize={9}
                tickLine={false}
                tickFormatter={(val) => val.toLocaleString("id-ID")}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "rgba(9,9,11,0.95)",
                  borderColor: "rgba(255,255,255,0.06)",
                  borderRadius: "12px",
                  boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)"
                }}
                labelStyle={{ color: "#94a3b8", fontSize: "10px", fontFamily: "monospace" }}
                itemStyle={{ color: "#e2e8f0", fontSize: "11px", fontFamily: "monospace" }}
                formatter={(value: any, name: any) => {
                  if (name === "price") return [formatPrice(value), "Close"];
                  if (name === "volume") return [value.toLocaleString(), "Volume"];
                  return [value.toFixed(1), name];
                }}
              />
              <Area type="monotone" dataKey="price" stroke="#6366f1" strokeWidth={2} fillOpacity={1} fill="url(#colorPrice)" />
              <Line type="monotone" dataKey="ema20" stroke="#38bdf8" strokeWidth={1} dot={false} strokeDasharray="3 3" />
              <Line type="monotone" dataKey="ema50" stroke="#f59e0b" strokeWidth={1} dot={false} strokeDasharray="3 3" />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-slate-600 text-xs font-mono">
            No chart data available
          </div>
        )}
      </div>

      {/* Volume Chart */}
      <div className="h-16 w-full border-t border-white/[0.04] pt-2">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="date" hide />
              <YAxis hide />
              <Bar dataKey="volume" fill="rgba(99,102,241,0.15)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        ) : null}
      </div>
    </div>
  );
}
export default PriceChart;
