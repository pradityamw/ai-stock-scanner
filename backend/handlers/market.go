package handlers

import (
	"stock-scanner/database"
	"stock-scanner/scraper"
	"time"

	"github.com/gofiber/fiber/v2"
)

// ── DB Models ─────────────────────────────────────────────────────────────────

type MarketRegimeModel struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Date      string    `json:"date"`
	Regime    string    `json:"regime"`
	Score     float64   `json:"score"`
	CreatedAt time.Time `json:"created_at"`
}

func (MarketRegimeModel) TableName() string { return "market_regime" }

// ── Handlers ──────────────────────────────────────────────────────────────────

// GET /api/market/regime
func GetMarketRegime(c *fiber.Ctx) error {
	var regime MarketRegimeModel
	if err := database.DB.
		Order("date DESC").
		First(&regime).Error; err != nil {
		// Return default if no data
		return c.JSON(fiber.Map{
			"regime": "NEUTRAL",
			"score":  50,
			"date":   time.Now().Format("2006-01-02"),
		})
	}
	return c.JSON(regime)
}

// GET /api/market/sectors
func GetSectorPerformance(c *fiber.Ctx) error {
	type SectorRow struct {
		Sector    string  `json:"sector"`
		AvgScore  float64 `json:"avg_score"`
		StockCount int    `json:"stock_count"`
		BuyCount  int     `json:"buy_count"`
	}

	var rows []SectorRow
	err := database.DB.
		Table("stock_scores ss").
		Select("s.sector, AVG(ss.opportunity_score) as avg_score, COUNT(DISTINCT s.id) as stock_count, SUM(CASE WHEN ss.classification = 'SWING' OR ss.classification = 'LONGTERM' THEN 1 ELSE 0 END) as buy_count").
		Joins("JOIN stocks s ON s.id = ss.stock_id").
		Where("ss.date = (SELECT MAX(date) FROM stock_scores)").
		Group("s.sector").
		Order("avg_score DESC").
		Scan(&rows).Error

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(rows)
}

// GET /api/market/breadth
func GetMarketBreadth(c *fiber.Ctx) error {
	type BreadthResult struct {
		Date        string  `json:"date"`
		Advancing   int     `json:"advancing"`
		Declining   int     `json:"declining"`
		Unchanged   int     `json:"unchanged"`
		TotalScanned int    `json:"total_scanned"`
		BullPct     float64 `json:"bull_pct"`
	}

	// Count stocks above vs below their EMA50 (approximate via score threshold)
	type CountRow struct {
		Category string `json:"category"`
		Count    int    `json:"count"`
	}

	var rows []CountRow
	err := database.DB.Raw(`
		SELECT 
			CASE 
				WHEN opportunity_score >= 60 THEN 'advancing'
				WHEN opportunity_score < 40 THEN 'declining'
				ELSE 'unchanged'
			END as category,
			COUNT(*) as count
		FROM stock_scores 
		WHERE date = (SELECT MAX(date) FROM stock_scores)
		GROUP BY category
	`).Scan(&rows).Error

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	result := BreadthResult{Date: time.Now().Format("2006-01-02")}
	for _, r := range rows {
		switch r.Category {
		case "advancing":
			result.Advancing = r.Count
		case "declining":
			result.Declining = r.Count
		case "unchanged":
			result.Unchanged = r.Count
		}
	}
	result.TotalScanned = result.Advancing + result.Declining + result.Unchanged
	if result.TotalScanned > 0 {
		result.BullPct = float64(result.Advancing) / float64(result.TotalScanned) * 100
	}

	return c.JSON(result)
}

// GET /api/market/foreign-flow
func GetForeignFlow(c *fiber.Ctx) error {
	today := time.Now().Format("2006-01-02")
	flow, err := scraper.FetchIDXForeignFlow(today)
	if err != nil {
		// Return empty data on error rather than 500
		return c.JSON(fiber.Map{
			"date":    today,
			"total_net": 0,
			"entries":   []interface{}{},
			"error":   err.Error(),
		})
	}
	return c.JSON(flow)
}
