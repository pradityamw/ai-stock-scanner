"use client";

import React from "react";
import { Loader2, CheckCircle, Circle } from "lucide-react";

interface AgentProgressProps {
  progress: number;
  message: string;
}

export function AgentProgress({ progress, message }: AgentProgressProps) {
  const steps = [
    { name: "Rule-Based Scanner", threshold: 10 },
    { name: "Technical Analyst", threshold: 30 },
    { name: "Fundamental Analyst", threshold: 50 },
    { name: "News Sentiment Analyst", threshold: 70 },
    { name: "Money Flow Analyst", threshold: 80 },
    { name: "Risk Analyst", threshold: 90 },
    { name: "Investment Committee", threshold: 100 }
  ];

  return (
    <div className="premium-card p-5 space-y-5 scanning-active">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold tracking-wide text-slate-200">AI Multi-Agent Pipeline</h3>
          <p className="text-xs text-slate-500 mt-1">{message}</p>
        </div>
        <div className="text-right">
          <span className="font-mono text-2xl font-bold text-transparent bg-gradient-to-r from-indigo-400 to-sky-400 bg-clip-text">
            {progress}%
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-white/[0.04] h-1.5 rounded-full overflow-hidden">
        <div
          className="bg-gradient-to-r from-indigo-500 to-sky-400 h-full rounded-full transition-all duration-500 shadow-sm shadow-indigo-500/30"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Steps List */}
      <div className="space-y-2 pt-1">
        {steps.map((step, idx) => {
          const isDone = progress >= step.threshold;
          const isActive = progress < step.threshold && (idx === 0 || progress >= steps[idx - 1].threshold);

          return (
            <div
              key={step.name}
              className={`flex items-center justify-between p-2.5 rounded-xl border transition-all duration-300 ${
                isActive
                  ? "bg-indigo-500/10 border-indigo-500/20 text-indigo-400"
                  : isDone
                  ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-400"
                  : "bg-transparent border-transparent text-slate-600"
              }`}
            >
              <div className="flex items-center gap-3">
                {isDone ? (
                  <CheckCircle size={14} className="text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <Loader2 size={14} className="animate-spin text-indigo-400 shrink-0" />
                ) : (
                  <Circle size={14} className="text-slate-700 shrink-0" />
                )}
                <span className="text-[11px] font-semibold uppercase tracking-wide">{step.name}</span>
              </div>
              <span className="text-[9px] font-bold uppercase font-mono opacity-70">
                {isDone ? "Done" : isActive ? "Running" : "Pending"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export default AgentProgress;
