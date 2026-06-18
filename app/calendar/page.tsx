"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Calendar,
  TrendingUp,
  DollarSign,
  ArrowRightLeft,
  RefreshCw,
  Filter,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertCircle,
  Loader2,
  Star,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────
interface CorporateEvent {
  ticker: string;
  name: string;
  type: "EARNINGS" | "DIVIDEND" | "EX_DIVIDEND" | "SPLIT";
  date: string;
  detail: string;
}

type EventFilter = "ALL" | "EARNINGS" | "DIVIDEND" | "EX_DIVIDEND";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────
const EVENT_META: Record<string, { color: string; bg: string; border: string; icon: React.ElementType; label: string }> = {
  EARNINGS:     { color: "text-sky-400",     bg: "bg-sky-500/10",     border: "border-sky-500/30",     icon: TrendingUp,      label: "Earnings"     },
  DIVIDEND:     { color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30", icon: DollarSign,      label: "Dividend"     },
  EX_DIVIDEND:  { color: "text-amber-400",   bg: "bg-amber-500/10",   border: "border-amber-500/30",   icon: ArrowRightLeft,  label: "Ex-Dividend"  },
  SPLIT:        { color: "text-purple-400",  bg: "bg-purple-500/10",  border: "border-purple-500/30",  icon: Star,            label: "Split"        },
};

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleString("id-ID", { month: "long", year: "numeric" });
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

function getFirstDayOfWeek(year: number, month: number) {
  return new Date(year, month, 1).getDay(); // 0=Sun
}

function toISODate(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Badge Component
// ─────────────────────────────────────────────────────────────────────────────
function EventBadge({ event }: { event: CorporateEvent }) {
  const meta = EVENT_META[event.type] ?? EVENT_META.EARNINGS;
  const Icon = meta.icon;
  return (
    <div className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-semibold ${meta.bg} ${meta.color} ${meta.border} border`}>
      <Icon size={8} />
      <span className="truncate max-w-[56px]">{event.ticker.replace(".JK", "")}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Day Cell
// ─────────────────────────────────────────────────────────────────────────────
function DayCell({
  day,
  dateStr,
  events,
  isToday,
  isSelected,
  onClick,
}: {
  day: number;
  dateStr: string;
  events: CorporateEvent[];
  isToday: boolean;
  isSelected: boolean;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`
        relative min-h-[88px] p-1.5 rounded-xl border cursor-pointer transition-all duration-200
        ${isSelected ? "border-indigo-500/60 bg-indigo-500/10 shadow-lg shadow-indigo-500/10" : "border-white/[0.04] hover:border-white/[0.08] bg-white/[0.01] hover:bg-white/[0.03]"}
      `}
    >
      {/* Day number */}
      <div className={`
        w-6 h-6 flex items-center justify-center rounded-full text-[11px] font-bold mb-1 transition-all
        ${isToday ? "bg-indigo-500 text-white" : isSelected ? "text-white" : "text-slate-400"}
      `}>
        {day}
      </div>

      {/* Events */}
      <div className="space-y-0.5">
        {events.slice(0, 3).map((ev, i) => (
          <EventBadge key={i} event={ev} />
        ))}
        {events.length > 3 && (
          <div className="text-[9px] text-slate-500 pl-1">+{events.length - 3} more</div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Event Detail Panel
// ─────────────────────────────────────────────────────────────────────────────
function EventDetailPanel({ events, dateStr }: { events: CorporateEvent[]; dateStr: string }) {
  if (events.length === 0) return null;

  const d = new Date(dateStr + "T00:00:00");
  const label = d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="glass-card rounded-2xl p-5 border border-white/[0.06] space-y-3 animate-fade-in">
      <div className="flex items-center gap-2 text-slate-300 font-semibold text-sm">
        <Clock size={14} className="text-indigo-400" />
        {label}
      </div>
      <div className="space-y-2">
        {events.map((ev, i) => {
          const meta = EVENT_META[ev.type] ?? EVENT_META.EARNINGS;
          const Icon = meta.icon;
          return (
            <div
              key={i}
              className={`flex items-center justify-between p-3 rounded-xl ${meta.bg} border ${meta.border} transition-all duration-200 hover:scale-[1.01]`}
            >
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg bg-white/5`}>
                  <Icon size={14} className={meta.color} />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-200">
                    {ev.ticker.replace(".JK", "")}
                    <span className="ml-1 text-slate-500 font-normal text-[10px]">— {ev.name}</span>
                  </div>
                  <div className={`text-[10px] font-medium ${meta.color}`}>{ev.detail}</div>
                </div>
              </div>
              <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${meta.bg} ${meta.color} border ${meta.border}`}>
                {meta.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Upcoming Events Sidebar
// ─────────────────────────────────────────────────────────────────────────────
function UpcomingList({ events }: { events: CorporateEvent[] }) {
  const today = new Date().toISOString().split("T")[0];
  const upcoming = events.filter((e) => e.date >= today).slice(0, 20);

  return (
    <div className="glass-card rounded-2xl p-4 border border-white/[0.06]">
      <h3 className="text-xs font-bold text-slate-300 tracking-widest uppercase mb-4 flex items-center gap-2">
        <Clock size={12} className="text-indigo-400" />
        Upcoming Events
      </h3>
      {upcoming.length === 0 ? (
        <p className="text-slate-600 text-xs text-center py-4">No upcoming events found</p>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1 custom-scroll">
          {upcoming.map((ev, i) => {
            const meta = EVENT_META[ev.type] ?? EVENT_META.EARNINGS;
            const Icon = meta.icon;
            const d = new Date(ev.date + "T00:00:00");
            const dayLabel = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
            return (
              <div key={i} className="flex items-center gap-3 group">
                <div className="text-center min-w-[36px]">
                  <div className={`text-[10px] font-black ${meta.color}`}>{dayLabel.split(" ")[0]}</div>
                  <div className="text-[9px] text-slate-500">{dayLabel.split(" ")[1]}</div>
                </div>
                <div className={`flex-1 flex items-center gap-2 p-2 rounded-lg ${meta.bg} border ${meta.border} transition-all group-hover:scale-[1.01]`}>
                  <Icon size={11} className={meta.color} />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-200 truncate">
                      {ev.ticker.replace(".JK", "")}
                    </div>
                    <div className={`text-[9px] ${meta.color}`}>{meta.label}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Stats Bar
// ─────────────────────────────────────────────────────────────────────────────
function StatsBar({ events }: { events: CorporateEvent[] }) {
  const today = new Date().toISOString().split("T")[0];
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  const nextWeekStr = nextWeek.toISOString().split("T")[0];

  const thisWeek  = events.filter((e) => e.date >= today && e.date <= nextWeekStr).length;
  const earnings  = events.filter((e) => e.type === "EARNINGS").length;
  const dividends = events.filter((e) => e.type === "DIVIDEND" || e.type === "EX_DIVIDEND").length;

  const stats = [
    { label: "Total Events",    value: events.length, color: "text-indigo-400",  bg: "bg-indigo-500/10" },
    { label: "This Week",       value: thisWeek,       color: "text-sky-400",    bg: "bg-sky-500/10"    },
    { label: "Earnings",        value: earnings,       color: "text-emerald-400",bg: "bg-emerald-500/10"},
    { label: "Dividend Events", value: dividends,      color: "text-amber-400",  bg: "bg-amber-500/10"  },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {stats.map((s) => (
        <div key={s.label} className={`glass-card rounded-xl p-4 border border-white/[0.05] ${s.bg}`}>
          <div className={`text-2xl font-black ${s.color}`}>{s.value}</div>
          <div className="text-[10px] text-slate-500 font-medium mt-0.5">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────────────────────
export default function CalendarPage() {
  const [events, setEvents]           = useState<CorporateEvent[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [filter, setFilter]           = useState<EventFilter>("ALL");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calYear, setCalYear]         = useState(new Date().getFullYear());
  const [calMonth, setCalMonth]       = useState(new Date().getMonth()); // 0-indexed

  const today = new Date().toISOString().split("T")[0];

  // ── Fetch ──────────────────────────────────────────────────────────────────
  async function loadEvents() {
    setLoading(true);
    setError(null);
    try {
      const res  = await fetch("/api/calendar");
      const data = await res.json();
      if (data.success) {
        setEvents(data.events ?? []);
      } else {
        setError(data.error ?? "Failed to load events");
      }
    } catch (e: any) {
      setError(e.message ?? "Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadEvents(); }, []);

  // ── Filtered events ────────────────────────────────────────────────────────
  const filteredEvents = useMemo(() => {
    if (filter === "ALL") return events;
    return events.filter((e) => e.type === filter);
  }, [events, filter]);

  // ── Events keyed by date ───────────────────────────────────────────────────
  const eventsByDate = useMemo(() => {
    const map: Record<string, CorporateEvent[]> = {};
    for (const ev of filteredEvents) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [filteredEvents]);

  // ── Calendar grid ──────────────────────────────────────────────────────────
  const daysInMonth   = getDaysInMonth(calYear, calMonth);
  const firstDayOfWeek = getFirstDayOfWeek(calYear, calMonth);
  const weeks: (number | null)[][] = [];
  let week: (number | null)[] = Array(firstDayOfWeek).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    week.push(d);
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length > 0) {
    while (week.length < 7) week.push(null);
    weeks.push(week);
  }

  const monthLabel = new Date(calYear, calMonth, 1)
    .toLocaleString("id-ID", { month: "long", year: "numeric" });

  const prevMonth = () => {
    if (calMonth === 0) { setCalYear(y => y - 1); setCalMonth(11); }
    else setCalMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) { setCalYear(y => y + 1); setCalMonth(0); }
    else setCalMonth(m => m + 1);
  };

  const DAYS_OF_WEEK = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const FILTER_OPTIONS: { key: EventFilter; label: string; color: string }[] = [
    { key: "ALL",         label: "All Events",   color: "text-slate-300" },
    { key: "EARNINGS",    label: "Earnings",      color: "text-sky-400"     },
    { key: "DIVIDEND",    label: "Dividend",      color: "text-emerald-400" },
    { key: "EX_DIVIDEND", label: "Ex-Dividend",   color: "text-amber-400"   },
  ];

  const selectedEvents = selectedDate ? (eventsByDate[selectedDate] ?? []) : [];

  return (
    <div className="space-y-6">
      {/* ── Page Header ───────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400 tracking-tight">
            Corporate Calendar
          </h1>
          <p className="text-slate-500 text-xs mt-1">
            Jadwal aksi korporasi IDX — earnings, dividen, ex-date
          </p>
        </div>
        <button
          onClick={loadEvents}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 text-xs font-semibold hover:bg-indigo-500/20 transition-all"
        >
          <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* ── Stats Bar ─────────────────────────────────────────────────────── */}
      {!loading && !error && <StatsBar events={filteredEvents} />}

      {/* ── Filter Pills ──────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter size={12} className="text-slate-500" />
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.key}
            onClick={() => setFilter(opt.key)}
            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
              filter === opt.key
                ? `${opt.color} bg-white/[0.06] border-white/[0.12]`
                : "text-slate-500 border-white/[0.04] hover:border-white/[0.08] hover:text-slate-300"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* ── Loading / Error State ─────────────────────────────────────────── */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-24 text-slate-500 gap-4">
          <Loader2 size={36} className="animate-spin text-indigo-400" />
          <p className="text-sm">Fetching corporate events from Yahoo Finance…</p>
          <p className="text-xs text-slate-600">This may take 15-30 seconds</p>
        </div>
      )}

      {error && !loading && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* ── Main Content ──────────────────────────────────────────────────── */}
      {!loading && !error && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_240px] gap-6">
          {/* ── Calendar Grid ───────────────────────────────────────────── */}
          <div className="space-y-4">
            {/* Month Navigation */}
            <div className="glass-card rounded-2xl p-5 border border-white/[0.06]">
              <div className="flex items-center justify-between mb-5">
                <button onClick={prevMonth} className="p-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 border border-white/[0.04] transition-all">
                  <ChevronLeft size={14} />
                </button>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-indigo-400" />
                  <span className="text-sm font-bold text-slate-200 capitalize">{monthLabel}</span>
                </div>
                <button onClick={nextMonth} className="p-2 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] text-slate-400 hover:text-slate-200 border border-white/[0.04] transition-all">
                  <ChevronRight size={14} />
                </button>
              </div>

              {/* Day headers */}
              <div className="grid grid-cols-7 gap-1.5 mb-2">
                {DAYS_OF_WEEK.map((d) => (
                  <div key={d} className="text-center text-[10px] font-bold text-slate-600 uppercase tracking-widest py-1">
                    {d}
                  </div>
                ))}
              </div>

              {/* Day cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {weeks.flat().map((day, idx) => {
                  if (!day) {
                    return <div key={`empty-${idx}`} className="min-h-[88px]" />;
                  }
                  const dateStr    = toISODate(calYear, calMonth, day);
                  const dayEvents  = eventsByDate[dateStr] ?? [];
                  const isToday    = dateStr === today;
                  const isSelected = dateStr === selectedDate;
                  return (
                    <DayCell
                      key={dateStr}
                      day={day}
                      dateStr={dateStr}
                      events={dayEvents}
                      isToday={isToday}
                      isSelected={isSelected}
                      onClick={() => setSelectedDate(isSelected ? null : dateStr)}
                    />
                  );
                })}
              </div>
            </div>

            {/* Detail Panel */}
            {selectedDate && (
              <EventDetailPanel events={selectedEvents} dateStr={selectedDate} />
            )}
          </div>

          {/* ── Right Sidebar: Upcoming Events ──────────────────────────── */}
          <UpcomingList events={filteredEvents} />
        </div>
      )}

      {/* ── Legend ────────────────────────────────────────────────────────── */}
      {!loading && !error && (
        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-white/[0.04]">
          <span className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">Legend:</span>
          {Object.entries(EVENT_META).map(([type, meta]) => {
            const Icon = meta.icon;
            return (
              <div key={type} className="flex items-center gap-1.5">
                <Icon size={11} className={meta.color} />
                <span className={`text-[10px] font-medium ${meta.color}`}>{meta.label}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
