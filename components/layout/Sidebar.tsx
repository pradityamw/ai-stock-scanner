"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Zap,
  TrendingUp,
  ShieldAlert,
  BookMarked,
  FileText,
  Settings,
  ChevronLeft,
  ChevronRight,
  LineChart,
  BarChart2,
  CalendarDays,
  PieChart,
  LogOut,
  Loader2,
  Cpu
} from "lucide-react";


interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (res.ok) {
        router.push("/login");
        router.refresh();
      } else {
        alert("Gagal logout. Silakan coba lagi.");
        setIsLoggingOut(false);
      }
    } catch (err) {
      alert("Error saat koneksi logout.");
      setIsLoggingOut(false);
    }
  };


  const navItems = [
    { name: "Dashboard",          href: "/",          icon: LayoutDashboard },
    { name: "Intraday Trading",    href: "/intraday",  icon: Zap },
    { name: "Swing Trading",       href: "/swing",     icon: TrendingUp },
    { name: "Long-Term Hold",      href: "/longterm",  icon: ShieldAlert },
    { name: "Watchlist",           href: "/watchlist", icon: BookMarked },
    { name: "Sector Rotation",     href: "/sectors",   icon: PieChart },
    { name: "Corp. Calendar",      href: "/calendar",  icon: CalendarDays },
    { name: "Daily Reports",       href: "/reports",   icon: FileText },
    { name: "Historical Backtest", href: "/backtest",  icon: LineChart },
    { name: "Accuracy Tracker",    href: "/accuracy",  icon: BarChart2 },
    { name: "Learning Center",     href: "/learning",  icon: Cpu },
    { name: "Settings & Weights",  href: "/settings",  icon: Settings },
  ];

  return (
    <div
      className={cn(
        "flex flex-col glass-sidebar transition-all duration-300 relative",
        isCollapsed ? "w-16" : "w-64",
        className
      )}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center px-5 border-b border-white/[0.04] justify-between">
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-wider text-slate-100">
          <LineChart className="h-5.5 w-5.5 text-indigo-400" />
          {!isCollapsed && (
            <span className="text-xs font-black tracking-[0.2em] text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-sky-400 to-emerald-400">
              STOCK HUNTER
            </span>
          )}
        </Link>
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1 rounded-md bg-white/[0.02] hover:bg-white/[0.06] text-slate-400 border border-white/[0.04] transition-all hidden md:block"
        >
          {isCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-5 space-y-1.5 px-3">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium tracking-wide transition-all group relative",
                isActive
                  ? "bg-white/[0.05] text-white shadow-sm"
                  : "text-slate-400 hover:bg-white/[0.02] hover:text-slate-200"
              )}
            >
              <Icon className={cn("h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover:scale-105", isActive ? "text-indigo-400" : "text-slate-500 group-hover:text-slate-400")} />
              {!isCollapsed && <span>{item.name}</span>}
              
              {/* Tooltip for collapsed state */}
              {isCollapsed && (
                <div className="absolute left-16 ml-2 px-2.5 py-1.5 bg-slate-900 border border-white/[0.06] text-slate-200 text-[10px] rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 shadow-xl whitespace-nowrap z-50">
                  {item.name}
                </div>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="px-3 py-2 border-t border-white/[0.04]">
        <button
          onClick={handleLogout}
          disabled={isLoggingOut}
          className={cn(
            "flex items-center w-full gap-3 px-3 py-2.5 rounded-xl text-xs font-medium tracking-wide transition-all group relative text-rose-400 hover:bg-rose-500/5",
            isLoggingOut && "opacity-50 cursor-not-allowed"
          )}
        >
          {isLoggingOut ? (
            <Loader2 className="h-4.5 w-4.5 animate-spin text-rose-400 shrink-0" />
          ) : (
            <LogOut className="h-4.5 w-4.5 shrink-0 transition-transform duration-200 group-hover:scale-105 text-rose-400" />
          )}
          {!isCollapsed && <span>{isLoggingOut ? "Keluar..." : "Logout"}</span>}
          
          {isCollapsed && (
            <div className="absolute left-16 ml-2 px-2.5 py-1.5 bg-slate-900 border border-white/[0.06] text-rose-400 text-[10px] rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 shadow-xl whitespace-nowrap z-50">
              Logout
            </div>
          )}
        </button>
      </div>

      {/* Footer Info */}
      <div className="p-5 border-t border-white/[0.04] text-center text-[9px] text-slate-600 font-mono tracking-widest uppercase">
        {!isCollapsed ? (
          <div className="space-y-0.5">
            <div className="text-slate-500 font-bold">AI STOCK SCANNER</div>
            <div className="text-slate-600">PRO VERSION v1.0</div>
          </div>
        ) : (
          <div>PRO</div>
        )}
      </div>
    </div>
  );
}
export default Sidebar;
