export interface Stock {
  id: number;
  ticker: string;
  name: string;
  sector: string;
  market_cap?: number;
  latest_score?: {
    opportunity_score: number;
    classification: string;
    confidence_score: number;
  };
}

export interface StockScore {
  opportunity_score: number;
  confidence_score: number;
  technical_score: number;
  flow_score: number;
  news_score: number;
  fundamental_score: number;
  risk_score: number;
  classification: string;
  ai_summary: string;
  bull_case: string[];
  bear_case: string[];
  technical_data: Record<string, any>;
  fundamental_data: Record<string, any>;
  flow_data: Record<string, any>;
  risk_data: Record<string, any>;
  news_data: { articles: any[] };
}

export interface StockDetail {
  ticker: string;
  name: string;
  sector: string;
  industry?: string;
  market_cap?: number;
  current_price?: number;
  pe_ratio?: number;
  pb_ratio?: number;
  latest_score: StockScore;
}

export interface PriceHistoryItem {
  Date: string;
  Open: number;
  High: number;
  Low: number;
  Close: number;
  Volume: number;
}

export interface MarketBreadth {
  ihsg?: {
    current: number;
    change: number;
    change_pct: number;
    volume: number;
    week_return_pct: number;
  };
  market_status: string;
}

export interface SectorData {
  sector: string;
  return_1m_pct: number;
  stocks_count: number;
  sentiment: string;
}

export interface Watchlist {
  id: number;
  name: string;
  description?: string;
  stocks: {
    ticker: string;
    name: string;
    sector: string;
    price?: number;
    opportunity_score?: number;
    classification?: string;
  }[];
}

export interface DailyReport {
  id: number;
  report_type: string; // PRE_MARKET | POST_MARKET
  date: string;
  content: {
    market_summary: string;
    ihsg: Record<string, any>;
    top_sector?: string;
    intraday?: any[];
    swing?: any[];
    longterm?: any[];
    best_opportunities?: any[];
  };
  telegram_sent: boolean;
  created_at: string;
}
