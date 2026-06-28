package handlers

import (
	"encoding/json"
	"stock-scanner/database"
	"stock-scanner/scanner"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

// GET /api/scanner/run  (also accepts POST)
// Triggers a new background scan and returns a job ID
func RunScanner(c *fiber.Ctx) error {
	jobID := uuid.New().String()
	scanner.RunFullScan(jobID)

	return c.JSON(fiber.Map{
		"success": true,
		"job_id":  jobID,
		"message": "Scan dimulai di background. Pantau progress di /api/scanner/status/" + jobID,
	})
}

// GET /api/scanner/status/:id
// Returns progress and results for a given scan job
func GetScanStatus(c *fiber.Ctx) error {
	jobID := c.Params("id")
	if jobID == "" {
		return c.Status(400).JSON(fiber.Map{"error": "job_id is required"})
	}

	job, ok := scanner.GetJob(jobID)
	if !ok {
		return c.Status(404).JSON(fiber.Map{"error": "Job not found"})
	}

	resp := fiber.Map{
		"job_id":     job.ID,
		"status":     job.Status,
		"progress":   job.Progress,
		"message":    job.Message,
		"started_at": job.StartedAt,
	}

	if !job.EndedAt.IsZero() {
		resp["ended_at"] = job.EndedAt
		duration := job.EndedAt.Sub(job.StartedAt).Seconds()
		resp["duration_sec"] = duration
	}

	if job.Status == "completed" && job.Results != nil {
		resp["results"] = job.Results
		resp["total"] = len(job.Results)
	}

	if job.Status == "error" {
		resp["error"] = job.Error
	}

	return c.JSON(resp)
}

// GET /api/scanner/status
// Returns the status of the latest scan from database
func GetLatestScanStatus(c *fiber.Ctx) error {
	if database.DB == nil {
		return c.JSON(fiber.Map{
			"is_running": false,
			"progress":   0,
			"message":    "Database not connected",
			"last_run":   nil,
		})
	}

	var status database.ScanStatus
	err := database.DB.Order("updated_at desc").Limit(1).First(&status).Error
	if err != nil {
		return c.JSON(fiber.Map{
			"is_running": false,
			"progress":   0,
			"message":    "Idle",
			"last_run":   nil,
		})
	}
	return c.JSON(fiber.Map{
		"is_running": status.IsRunning,
		"progress":   status.Progress,
		"message":    status.Message,
		"last_run":   status.LastRun,
	})
}

// GET /api/scanner/results
// Returns the latest completed scan results from DB
func GetLatestScanResults(c *fiber.Ctx) error {
	if database.DB == nil {
		return c.Status(500).JSON(fiber.Map{"error": "Database not connected"})
	}

	since := time.Now().AddDate(0, 0, -7).Format("2006-01-02")

	type QueryRow struct {
		Ticker           string  `json:"ticker"`
		Name             string  `json:"name"`
		Sector           string  `json:"sector"`
		OpportunityScore float64 `json:"opportunity_score"`
		ConfidenceScore  float64 `json:"confidence_score"`
		Classification   string  `json:"classification"`
		AISummary        string  `json:"ai_summary"`
		TechnicalScore   float64 `json:"technical_score"`
		FlowScore        float64 `json:"flow_score"`
		NewsScore        float64 `json:"news_score"`
		FundamentalScore float64 `json:"fundamental_score"`
		RiskScore        float64 `json:"risk_score"`
		TechnicalData    string  `json:"technical_data"`
		FlowData         string  `json:"flow_data"`
		RiskData         string  `json:"risk_data"`
		FundamentalData  string  `json:"fundamental_data"`
		Date             string  `json:"date"`
	}

	var rows []QueryRow
	err := database.DB.
		Table("stock_scores ss").
		Select("s.ticker, s.name, s.sector, ss.opportunity_score, ss.confidence_score, ss.classification, ss.ai_summary, ss.technical_score, ss.flow_score, ss.news_score, ss.fundamental_score, ss.risk_score, ss.technical_data, ss.flow_data, ss.risk_data, ss.fundamental_data, ss.date").
		Joins("JOIN stocks s ON s.id = ss.stock_id").
		Where("ss.date >= ?", since).
		Order("ss.opportunity_score DESC").
		Limit(20).
		Scan(&rows).Error

	if err != nil || len(rows) == 0 {
		// Fallback: try latest date
		err = database.DB.
			Table("stock_scores ss").
			Select("s.ticker, s.name, s.sector, ss.opportunity_score, ss.confidence_score, ss.classification, ss.ai_summary, ss.technical_score, ss.flow_score, ss.news_score, ss.fundamental_score, ss.risk_score, ss.technical_data, ss.flow_data, ss.risk_data, ss.fundamental_data, ss.date").
			Joins("JOIN stocks s ON s.id = ss.stock_id").
			Where("ss.date = (SELECT MAX(date) FROM stock_scores)").
			Order("ss.opportunity_score DESC").
			Limit(20).
			Scan(&rows).Error
	}

	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	type ScoreMap struct {
		Technical   float64 `json:"technical"`
		Flow        float64 `json:"flow"`
		News        float64 `json:"news"`
		Fundamental float64 `json:"fundamental"`
		Risk        float64 `json:"risk"`
	}

	type FrontResult struct {
		Ticker           string                 `json:"ticker"`
		Name             string                 `json:"name"`
		Sector           string                 `json:"sector"`
		OpportunityScore float64                `json:"opportunity_score"`
		ConfidenceScore  float64                `json:"confidence_score"`
		Classification   string                 `json:"classification"`
		AISummary        string                 `json:"ai_summary"`
		Price            float64                `json:"price"`
		Scores           ScoreMap               `json:"scores"`
		TechnicalData    map[string]interface{} `json:"technical_data"`
		FlowData         map[string]interface{} `json:"flow_data"`
		RiskData         map[string]interface{} `json:"risk_data"`
		FundamentalData  map[string]interface{} `json:"fundamental_data"`
		Date             string                 `json:"date"`
	}

	results := make([]FrontResult, len(rows))
	for i, r := range rows {
		var techMap map[string]interface{}
		var flowMap map[string]interface{}
		var riskMap map[string]interface{}
		var fundMap map[string]interface{}

		_ = json.Unmarshal([]byte(r.TechnicalData), &techMap)
		_ = json.Unmarshal([]byte(r.FlowData), &flowMap)
		_ = json.Unmarshal([]byte(r.RiskData), &riskMap)
		_ = json.Unmarshal([]byte(r.FundamentalData), &fundMap)

		price := 0.0
		if techMap != nil {
			if p, ok := techMap["price"].(float64); ok {
				price = p
			}
		}

		results[i] = FrontResult{
			Ticker:           r.Ticker,
			Name:             r.Name,
			Sector:           r.Sector,
			OpportunityScore: r.OpportunityScore,
			ConfidenceScore:  r.ConfidenceScore,
			Classification:   r.Classification,
			AISummary:        r.AISummary,
			Price:            price,
			Scores: ScoreMap{
				Technical:   r.TechnicalScore,
				Flow:        r.FlowScore,
				News:        r.NewsScore,
				Fundamental: r.FundamentalScore,
				Risk:        r.RiskScore,
			},
			TechnicalData:    techMap,
			FlowData:         flowMap,
			RiskData:         riskMap,
			FundamentalData:  fundMap,
			Date:             r.Date,
		}
	}

	return c.JSON(results)
}
