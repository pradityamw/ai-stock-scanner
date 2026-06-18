"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface ScoreGaugeProps {
  score: number;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function ScoreGauge({ score, label, size = "md", className }: ScoreGaugeProps) {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  let strokeColor = "stroke-rose-500";
  let textColor = "text-rose-400";
  let glowColor = "rgba(244, 63, 94, 0.25)";

  if (score >= 75) {
    strokeColor = "stroke-emerald-400";
    textColor = "text-emerald-400";
    glowColor = "rgba(52, 211, 153, 0.25)";
  } else if (score >= 60) {
    strokeColor = "stroke-indigo-400";
    textColor = "text-indigo-400";
    glowColor = "rgba(99, 102, 241, 0.25)";
  } else if (score >= 40) {
    strokeColor = "stroke-amber-400";
    textColor = "text-amber-400";
    glowColor = "rgba(251, 191, 36, 0.25)";
  }

  const dimensions = {
    sm: { box: 56, text: "text-xs", label: "text-[8px]" },
    md: { box: 76, text: "text-lg", label: "text-[9px]" },
    lg: { box: 110, text: "text-2xl", label: "text-xs" },
  };

  const dim = dimensions[size];

  return (
    <div className={cn("flex flex-col items-center justify-center", className)}>
      <div className="relative" style={{ width: dim.box, height: dim.box }}>
        {/* SVG Circle */}
        <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
          {/* Background circle */}
          <circle
            cx="40"
            cy="40"
            r={radius}
            className="fill-none"
            stroke="rgba(255,255,255,0.04)"
            strokeWidth="6"
          />
          {/* Progress circle */}
          <circle
            cx="40"
            cy="40"
            r={radius}
            className={cn(strokeColor, "fill-none transition-all duration-1000 ease-out")}
            strokeWidth="6"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 6px ${glowColor})`
            }}
          />
        </svg>
        {/* Center Score Text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn(textColor, "font-bold font-mono", dim.text)}>
            {score.toFixed(0)}
          </span>
          {label && (
            <span className={cn("text-slate-500 font-bold uppercase tracking-wider", dim.label)}>
              {label}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
export default ScoreGauge;
