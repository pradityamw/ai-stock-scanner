package handlers

import (
	"stock-scanner/database"
	"time"

	"github.com/gofiber/fiber/v2"
)

// ── DB Models ─────────────────────────────────────────────────────────────────

type DailyReport struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Date      string    `json:"date"`
	Content   string    `json:"content"`
	Summary   string    `json:"summary"`
	CreatedAt time.Time `json:"created_at"`
}

func (DailyReport) TableName() string { return "daily_reports" }

// ── Handlers ──────────────────────────────────────────────────────────────────

// GET /api/reports
// Returns list of available daily reports
func GetReports(c *fiber.Ctx) error {
	type ReportMeta struct {
		ID      uint      `json:"id"`
		Date    string    `json:"date"`
		Summary string    `json:"summary"`
		CreatedAt time.Time `json:"created_at"`
	}

	var reports []ReportMeta
	err := database.DB.
		Table("daily_reports").
		Select("id, date, summary, created_at").
		Order("date DESC").
		Limit(30).
		Scan(&reports).Error

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.JSON(reports)
}

// GET /api/reports/latest
// Returns the most recent daily report
func GetLatestReport(c *fiber.Ctx) error {
	var report DailyReport
	if err := database.DB.Order("date DESC").First(&report).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{
			"error": "No reports found. Jalankan scan terlebih dahulu.",
		})
	}
	return c.JSON(report)
}

// GET /api/reports/:id
// Returns a specific report by ID
func GetReport(c *fiber.Ctx) error {
	id := c.Params("id")
	var report DailyReport
	if err := database.DB.First(&report, id).Error; err != nil {
		return c.Status(404).JSON(fiber.Map{"error": "Report not found"})
	}
	return c.JSON(report)
}
