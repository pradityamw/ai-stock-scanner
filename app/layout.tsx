import { headers } from "next/headers";
import "./globals.css";
import React from "react";
import Sidebar from "@/components/layout/Sidebar";
import MarketHeader from "@/components/layout/MarketHeader";

export const metadata = {
  title: "AI Stock Hunter Indonesia Pro",
  description: "Premium AI-powered multi-agent stock research platform for Indonesian market (BEI/IDX).",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerList = headers();
  const pathname = headerList.get("x-pathname") || "";
  const isLoginPage = pathname === "/login";

  if (isLoginPage) {
    return (
      <html lang="id" className="dark">
        <head>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />
        </head>
        <body className="bg-[#050508] text-slate-100 flex h-screen overflow-hidden">
          <div className="flex-1 overflow-y-auto">
            {children}
          </div>
        </body>
      </html>
    );
  }

  return (
    <html lang="id" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet" />
      </head>
      <body className="bg-[#07070a] text-slate-100 flex h-screen overflow-hidden">
        {/* Navigation Sidebar */}
        <Sidebar className="shrink-0" />

        {/* Content Wrapper */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Top Sticky Header */}
          <MarketHeader />

          {/* Page Body */}
          <main className="flex-1 overflow-y-auto p-6">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
export const dynamic = "force-dynamic";

