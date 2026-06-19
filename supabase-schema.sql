-- ============================================================
-- AI Stock Hunter Indonesia Pro — Supabase Schema
-- Run this in your Supabase SQL Editor to set up the database
-- ============================================================

-- ---- Stocks Table ------------------------------------------
CREATE TABLE IF NOT EXISTS stocks (
  id          BIGSERIAL PRIMARY KEY,
  ticker      TEXT UNIQUE NOT NULL,
  name        TEXT NOT NULL,
  sector      TEXT,
  industry    TEXT,
  market_cap  BIGINT DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ---- Stock Prices Table ------------------------------------
CREATE TABLE IF NOT EXISTS stock_prices (
  id          BIGSERIAL PRIMARY KEY,
  stock_id    BIGINT REFERENCES stocks(id) ON DELETE CASCADE,
  date        DATE NOT NULL,
  open        NUMERIC(18, 4),
  high        NUMERIC(18, 4),
  low         NUMERIC(18, 4),
  close       NUMERIC(18, 4),
  volume      BIGINT,
  UNIQUE(stock_id, date)
);

-- ---- Stock Scores Table ------------------------------------
CREATE TABLE IF NOT EXISTS stock_scores (
  id                  BIGSERIAL PRIMARY KEY,
  stock_id            BIGINT REFERENCES stocks(id) ON DELETE CASCADE,
  date                DATE NOT NULL,
  opportunity_score   NUMERIC(5, 2) DEFAULT 0,
  confidence_score    NUMERIC(5, 2) DEFAULT 0,
  technical_score     NUMERIC(5, 2) DEFAULT 0,
  flow_score          NUMERIC(5, 2) DEFAULT 0,
  news_score          NUMERIC(5, 2) DEFAULT 0,
  fundamental_score   NUMERIC(5, 2) DEFAULT 0,
  risk_score          NUMERIC(5, 2) DEFAULT 0,
  classification      TEXT DEFAULT 'NEUTRAL',
  ai_summary          TEXT,
  bull_case           TEXT,
  bear_case           TEXT,
  technical_data      JSONB DEFAULT '{}',
  fundamental_data    JSONB DEFAULT '{}',
  flow_data           JSONB DEFAULT '{}',
  risk_data           JSONB DEFAULT '{}',
  news_data           JSONB DEFAULT '{"articles": []}',
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(stock_id, date)
);

-- ---- Watchlists Table --------------------------------------
CREATE TABLE IF NOT EXISTS watchlists (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT DEFAULT '',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ---- Watchlist Items Table ----------------------------------
CREATE TABLE IF NOT EXISTS watchlist_items (
  id            BIGSERIAL PRIMARY KEY,
  watchlist_id  BIGINT REFERENCES watchlists(id) ON DELETE CASCADE,
  ticker        TEXT NOT NULL,
  added_at      TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(watchlist_id, ticker)
);

-- ---- Daily Reports Table -----------------------------------
CREATE TABLE IF NOT EXISTS daily_reports (
  id                BIGSERIAL PRIMARY KEY,
  report_type       TEXT NOT NULL DEFAULT 'PRE_MARKET', -- PRE_MARKET | POST_MARKET
  date              DATE NOT NULL,
  content           JSONB DEFAULT '{}',
  telegram_sent     BOOLEAN DEFAULT FALSE,
  telegram_sent_at  TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(report_type, date)
);

-- Migration: add telegram_sent_at and unique constraint if table already exists
ALTER TABLE daily_reports ADD COLUMN IF NOT EXISTS telegram_sent_at TIMESTAMPTZ;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'daily_reports_report_type_date_key'
  ) THEN
    ALTER TABLE daily_reports ADD CONSTRAINT daily_reports_report_type_date_key UNIQUE (report_type, date);
  END IF;
END $$;

-- ---- Scan Status Table (for progress tracking) -------------
CREATE TABLE IF NOT EXISTS scan_status (
  id          BIGSERIAL PRIMARY KEY,
  is_running  BOOLEAN DEFAULT FALSE,
  progress    INT DEFAULT 0,
  message     TEXT DEFAULT 'Idle',
  last_run    TIMESTAMPTZ,
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Insert initial scan status row
INSERT INTO scan_status (is_running, progress, message) VALUES (FALSE, 0, 'Idle')
ON CONFLICT DO NOTHING;

-- ---- Market Data Cache (foreign flow, etc.) --------
CREATE TABLE IF NOT EXISTS market_data_cache (
  key         TEXT PRIMARY KEY,
  payload     JSONB DEFAULT '{}',
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE market_data_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service role full access to market_data_cache" ON market_data_cache FOR ALL USING (TRUE);


CREATE TABLE IF NOT EXISTS scan_accuracy (
  id                   BIGSERIAL PRIMARY KEY,
  ticker               TEXT NOT NULL,
  classification       TEXT NOT NULL,          -- INTRADAY | SWING | LONGTERM
  entry_price          NUMERIC(18, 4),         -- Price at recommendation time
  opportunity_score    NUMERIC(5, 2),
  recommendation_date  DATE NOT NULL,
  actual_price_1d      NUMERIC(18, 4),         -- Close price 1 trading day after
  actual_price_3d      NUMERIC(18, 4),         -- Close price 3 trading days after
  actual_price_5d      NUMERIC(18, 4),         -- Close price 5 trading days after
  created_at           TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(ticker, recommendation_date)
);

ALTER TABLE scan_accuracy ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service role full access to scan_accuracy" ON scan_accuracy FOR ALL USING (TRUE);
CREATE INDEX IF NOT EXISTS idx_scan_accuracy_date ON scan_accuracy(recommendation_date DESC);
CREATE INDEX IF NOT EXISTS idx_scan_accuracy_class ON scan_accuracy(classification);


-- ---- Enable Row Level Security (RLS) ----------------------
-- Note: For a private app, you can disable RLS or set permissive policies
ALTER TABLE stocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE scan_status ENABLE ROW LEVEL SECURITY;

-- Allow all operations for the service role (used by backend API)
CREATE POLICY "Allow service role full access to stocks" ON stocks FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to stock_prices" ON stock_prices FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to stock_scores" ON stock_scores FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to watchlists" ON watchlists FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to watchlist_items" ON watchlist_items FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to daily_reports" ON daily_reports FOR ALL USING (TRUE);
CREATE POLICY "Allow service role full access to scan_status" ON scan_status FOR ALL USING (TRUE);

-- ---- Indexes for Performance --------------------------------
CREATE INDEX IF NOT EXISTS idx_stock_scores_stock_id ON stock_scores(stock_id);
CREATE INDEX IF NOT EXISTS idx_stock_scores_date ON stock_scores(date DESC);
CREATE INDEX IF NOT EXISTS idx_stock_scores_classification ON stock_scores(classification);
CREATE INDEX IF NOT EXISTS idx_stock_prices_stock_id ON stock_prices(stock_id);
CREATE INDEX IF NOT EXISTS idx_stock_prices_date ON stock_prices(date DESC);
CREATE INDEX IF NOT EXISTS idx_watchlist_items_watchlist_id ON watchlist_items(watchlist_id);

-- ---- Recommendation History Table --------------------------
CREATE TABLE IF NOT EXISTS recommendation_history (
  id                      BIGSERIAL PRIMARY KEY,
  scan_date               DATE NOT NULL,
  ticker                  TEXT NOT NULL,
  company_name            TEXT,
  close_price             NUMERIC(18, 4) NOT NULL,
  opportunity_score       NUMERIC(5, 2) DEFAULT 0,
  technical_score         NUMERIC(5, 2) DEFAULT 0,
  flow_score              NUMERIC(5, 2) DEFAULT 0,
  fundamental_score       NUMERIC(5, 2) DEFAULT 0,
  risk_score              NUMERIC(5, 2) DEFAULT 0,
  news_score              NUMERIC(5, 2) DEFAULT 0,
  market_score            NUMERIC(5, 2) DEFAULT 0,
  relative_strength_score NUMERIC(5, 2) DEFAULT 0,
  entry_timing_score      NUMERIC(5, 2) DEFAULT 0,
  conviction_score        NUMERIC(5, 2) DEFAULT 0,
  foreign_flow            TEXT,
  liquidity_grade         TEXT,
  sector                  TEXT,
  recommendation          TEXT NOT NULL, -- INTRADAY | SWING | LONGTERM | NEUTRAL
  tp                      NUMERIC(18, 4),
  sl                      NUMERIC(18, 4),
  atr                     NUMERIC(18, 4),
  ai_summary              TEXT,
  
  -- Outcomes (Updated automatically after market close)
  return_1d               NUMERIC(18, 4),
  return_3d               NUMERIC(18, 4),
  return_5d               NUMERIC(18, 4),
  return_10d              NUMERIC(18, 4),
  return_20d              NUMERIC(18, 4),
  max_gain                NUMERIC(18, 4),
  max_drawdown            NUMERIC(18, 4),
  tp_reached              BOOLEAN DEFAULT FALSE,
  sl_reached              BOOLEAN DEFAULT FALSE,
  holding_days            INTEGER,
  prediction_result       TEXT DEFAULT 'NEUTRAL', -- SUCCESS | FAILED | NEUTRAL
  success_probability     NUMERIC(5, 2) DEFAULT 0,
  
  created_at              TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(scan_date, ticker)
);

ALTER TABLE recommendation_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow service role full access to recommendation_history" ON recommendation_history FOR ALL USING (TRUE);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_rec_history_scan_date ON recommendation_history(scan_date DESC);
CREATE INDEX IF NOT EXISTS idx_rec_history_ticker ON recommendation_history(ticker);
CREATE INDEX IF NOT EXISTS idx_rec_history_recommendation ON recommendation_history(recommendation);
CREATE INDEX IF NOT EXISTS idx_rec_history_prediction ON recommendation_history(prediction_result);

-- Done! ✅
