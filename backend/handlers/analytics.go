package handlers

import (
	"stock-scanner/database"

	"github.com/gofiber/fiber/v2"
)

// GET /api/analytics/performance
// Returns scan performance metrics
func GetPerformance(c *fiber.Ctx) error {
	type PerfRow struct {
		Date             string  `json:"date"`
		TotalScanned     int     `json:"total_scanned"`
		AvgOpportunity   float64 `json:"avg_opportunity"`
		BuySignals       int     `json:"buy_signals"`
		HoldSignals      int     `json:"hold_signals"`
		AvoidSignals     int     `json:"avoid_signals"`
	}

	var rows []PerfRow
	err := database.DB.Raw(`
		SELECT 
			date,
			COUNT(*) as total_scanned,
			ROUND(AVG(opportunity_score)::numeric, 2) as avg_opportunity,
			SUM(CASE WHEN opportunity_score >= 60 THEN 1 ELSE 0 END) as buy_signals,
			SUM(CASE WHEN opportunity_score >= 40 AND opportunity_score < 60 THEN 1 ELSE 0 END) as hold_signals,
			SUM(CASE WHEN opportunity_score < 40 THEN 1 ELSE 0 END) as avoid_signals
		FROM stock_scores
		GROUP BY date
		ORDER BY date DESC
		LIMIT 30
	`).Scan(&rows).Error

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(rows)
}
