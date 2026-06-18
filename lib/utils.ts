import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatPrice(price: number | undefined | null): string {
  if (price === undefined || price === null) return "Rp -";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(price);
}

export function formatChange(change: number | undefined | null): string {
  if (change === undefined || change === null) return "0.00%";
  const prefix = change >= 0 ? "+" : "";
  return `${prefix}${change.toFixed(2)}%`;
}

export function getScoreColor(score: number): string {
  if (score >= 75) return "text-emerald-400 border-emerald-400 bg-emerald-500/10";
  if (score >= 60) return "text-cyan-400 border-cyan-400 bg-cyan-500/10";
  if (score >= 40) return "text-amber-400 border-amber-400 bg-amber-500/10";
  return "text-rose-400 border-rose-400 bg-rose-500/10";
}

export function getClassificationBadgeColor(classification: string): string {
  switch (classification) {
    case "INTRADAY":
      return "bg-rose-500/20 text-rose-400 border-rose-500/30";
    case "SWING":
      return "bg-cyan-500/20 text-cyan-400 border-cyan-500/30";
    case "LONGTERM":
      return "bg-emerald-500/20 text-emerald-400 border-emerald-500/30";
    default:
      return "bg-slate-500/20 text-slate-400 border-slate-500/30";
  }
}

export function isMarketOpen(): boolean {
  const now = new Date();
  // Convert current time to WIB (UTC+7)
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibTime = new Date(utc + 3600000 * 7);

  const day = wibTime.getDay();
  if (day === 0 || day === 6) return false; // weekend

  const hours = wibTime.getHours();
  const minutes = wibTime.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  const openTime = 9 * 60; // 09:00 WIB
  const closeTime = 15 * 60 + 55; // 15:55 WIB

  return totalMinutes >= openTime && totalMinutes <= closeTime;
}
