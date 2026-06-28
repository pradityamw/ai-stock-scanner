package handlers

import (
	"stock-scanner/database"
	"stock-scanner/scraper"
	"time"

	"github.com/gofiber/fiber/v2"
)

// ── DB Models ─────────────────────────────────────────────────────────────────

type StockModel struct {
	ID     uint   `gorm:"primaryKey" json:"id"`
	Ticker string `json:"ticker"`
	Name   string `json:"name"`
	Sector string `json:"sector"`
}

func (StockModel) TableName() string { return "stocks" }

type StockScore struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	StockID          uint      `json:"stock_id"`
	Date             string    `json:"date"`
	OpportunityScore float64   `json:"opportunity_score"`
	ConfidenceScore  float64   `json:"confidence_score"`
	Classification   string    `json:"classification"`
	AISummary        string    `json:"ai_summary"`
	CreatedAt        time.Time `json:"created_at"`
}

func (StockScore) TableName() string { return "stock_scores" }

// ── Handlers ──────────────────────────────────────────────────────────────────

// GET /api/stocks
// Returns all stocks in the database
func GetStocks(c *fiber.Ctx) error {
	var stocks []StockModel
	if err := database.DB.Order("ticker asc").Find(&stocks).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(stocks)
}

// GET /api/stocks/top
// Returns stocks with the highest opportunity scores from the latest scan
func GetTopStocks(c *fiber.Ctx) error {
	today := time.Now().Format("2006-01-02")
	limit := c.QueryInt("limit", 20)

	type TopStock struct {
		StockID          uint    `json:"stock_id"`
		Ticker           string  `json:"ticker"`
		Name             string  `json:"name"`
		Sector           string  `json:"sector"`
		OpportunityScore float64 `json:"opportunity_score"`
		ConfidenceScore  float64 `json:"confidence_score"`
		Classification   string  `json:"classification"`
		AISummary        string  `json:"ai_summary"`
		Date             string  `json:"date"`
	}

	var results []TopStock
	err := database.DB.
		Table("stock_scores ss").
		Select("ss.stock_id, s.ticker, s.name, s.sector, ss.opportunity_score, ss.confidence_score, ss.classification, ss.ai_summary, ss.date").
		Joins("JOIN stocks s ON s.id = ss.stock_id").
		Where("ss.date = ?", today).
		Order("ss.opportunity_score DESC").
		Limit(limit).
		Scan(&results).Error

	if err != nil || len(results) == 0 {
		// Try most recent date
		err = database.DB.
			Table("stock_scores ss").
			Select("ss.stock_id, s.ticker, s.name, s.sector, ss.opportunity_score, ss.confidence_score, ss.classification, ss.ai_summary, ss.date").
			Joins("JOIN stocks s ON s.id = ss.stock_id").
			Where("ss.date = (SELECT MAX(date) FROM stock_scores)").
			Order("ss.opportunity_score DESC").
			Limit(limit).
			Scan(&results).Error
	}

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(results)
}

// GET /api/stocks/:ticker
// Returns detailed info for a single stock
func GetStock(c *fiber.Ctx) error {
	ticker := c.Params("ticker")
	if ticker == "" {
		return c.Status(400).JSON(fiber.Map{"error": "ticker is required"})
	}

	// Normalize to YF format
	if len(ticker) <= 4 {
		ticker = ticker + ".JK"
	}
	ticker = c.Params("ticker") + ".JK"
	if len(ticker) > 7 {
		ticker = c.Params("ticker")
	}

	quote, err := scraper.FetchQuote(ticker)
	if err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "Stock not found: " + err.Error()})
	}

	return c.JSON(quote)
}

// GET /api/stocks/:ticker/history
// Returns OHLCV history for charting
func GetStockHistory(c *fiber.Ctx) error {
	ticker := c.Params("ticker")
	period := c.Query("period", "6mo") // default 6 months

	// Calculate dates based on period
	end := time.Now().Format("2006-01-02")
	var start string
	switch period {
	case "1mo":
		start = time.Now().AddDate(0, -1, 0).Format("2006-01-02")
	case "3mo":
		start = time.Now().AddDate(0, -3, 0).Format("2006-01-02")
	case "6mo":
		start = time.Now().AddDate(0, -6, 0).Format("2006-01-02")
	case "1y":
		start = time.Now().AddDate(-1, 0, 0).Format("2006-01-02")
	case "2y":
		start = time.Now().AddDate(-2, 0, 0).Format("2006-01-02")
	default:
		start = time.Now().AddDate(0, -6, 0).Format("2006-01-02")
	}

	history, err := scraper.FetchHistorical(ticker, start, end)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(history)
}

// GET /api/stocks/:ticker/scores
// Returns historical AI scores for a stock
func GetStockScores(c *fiber.Ctx) error {
	ticker := c.Params("ticker")
	if ticker == "" {
		return c.Status(400).JSON(fiber.Map{"error": "ticker is required"})
	}

	type ScoreRow struct {
		Date             string  `json:"date"`
		OpportunityScore float64 `json:"opportunity_score"`
		ConfidenceScore  float64 `json:"confidence_score"`
		Classification   string  `json:"classification"`
	}

	var rows []ScoreRow
	err := database.DB.
		Table("stock_scores ss").
		Select("ss.date, ss.opportunity_score, ss.confidence_score, ss.classification").
		Joins("JOIN stocks s ON s.id = ss.stock_id").
		Where("s.ticker = ?", ticker).
		Order("ss.date DESC").
		Limit(90).
		Scan(&rows).Error

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(rows)
}
