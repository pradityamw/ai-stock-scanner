package scanner

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"sort"
	"strings"
	"sync"
	"time"

	"stock-scanner/config"
	"stock-scanner/database"

	"github.com/google/generative-ai-go/genai"
	"google.golang.org/api/option"
)

// ──────────────────────────────────────────────────────────────────────────────
// Scan Job State (in-memory, keyed by job ID)
// ──────────────────────────────────────────────────────────────────────────────

type ScanJob struct {
	ID        string
	Status    string // "running" | "completed" | "error"
	Progress  int
	Message   string
	Results   []AgentResult
	StartedAt time.Time
	EndedAt   time.Time
	Error     string
}

var (
	jobsMu sync.RWMutex
	jobs   = make(map[string]*ScanJob)
)

func GetJob(id string) (*ScanJob, bool) {
	jobsMu.RLock()
	defer jobsMu.RUnlock()
	j, ok := jobs[id]
	return j, ok
}

func setJob(j *ScanJob) {
	jobsMu.Lock()
	defer jobsMu.Unlock()
	jobs[j.ID] = j
}

func updateJob(id string, fn func(*ScanJob)) {
	jobsMu.Lock()
	defer jobsMu.Unlock()
	if j, ok := jobs[id]; ok {
		fn(j)

		// Persist status to database
		if database.DB != nil {
			var status database.ScanStatus
			err := database.DB.Order("updated_at desc").Limit(1).First(&status).Error
			if err != nil {
				status = database.ScanStatus{
					IsRunning: j.Status == "running",
					Progress:  j.Progress,
					Message:   j.Message,
					LastRun:   j.StartedAt,
					UpdatedAt: time.Now(),
				}
				database.DB.Create(&status)
			} else {
				status.IsRunning = j.Status == "running"
				status.Progress = j.Progress
				status.Message = j.Message
				if j.Status == "running" && j.Progress == 2 {
					status.LastRun = j.StartedAt
				}
				status.UpdatedAt = time.Now()
				database.DB.Save(&status)
			}
		}
	}
}

// ──────────────────────────────────────────────────────────────────────────────
// Gemini Client Builder (with key rotation)
// ──────────────────────────────────────────────────────────────────────────────

func newGeminiClient(ctx context.Context) (*genai.Client, error) {
	keys := config.AppConfig.GeminiKeys()
	for _, key := range keys {
		client, err := genai.NewClient(ctx, option.WithAPIKey(key))
		if err == nil {
			return client, nil
		}
	}
	return nil, fmt.Errorf("no valid Gemini API key found (tried %d keys)", len(keys))
}

// ──────────────────────────────────────────────────────────────────────────────
// Main Pipeline: RunFullScan
// ──────────────────────────────────────────────────────────────────────────────

// RunFullScan launches the complete multi-step scan pipeline in the background.
// It returns a job ID immediately. Poll GetJob(id) for progress and results.
func RunFullScan(jobID string) {
	job := &ScanJob{
		ID:        jobID,
		Status:    "running",
		Progress:  0,
		Message:   "Memulai scan...",
		StartedAt: time.Now(),
	}
	setJob(job)

	go func() {
		ctx := context.Background()

		defer func() {
			if r := recover(); r != nil {
				updateJob(jobID, func(j *ScanJob) {
					j.Status = "error"
					j.Error = fmt.Sprintf("Panic: %v", r)
					j.EndedAt = time.Now()
				})
			}
		}()

		// ── Step 1: Pre-scan (liquidity filter + technical scoring) ──────────
		updateJob(jobID, func(j *ScanJob) {
			j.Progress = 2
			j.Message = "Memulai pre-scan semua saham IDX..."
		})

		progressCb := func(pct int, msg string) {
			updateJob(jobID, func(j *ScanJob) {
				j.Progress = pct
				j.Message = msg
			})
		}

		scanResults, err := ScanAllStocks(progressCb)
		if err != nil {
			updateJob(jobID, func(j *ScanJob) {
				j.Status = "error"
				j.Error = fmt.Sprintf("Pre-scan failed: %v", err)
				j.EndedAt = time.Now()
			})
			return
		}

		log.Printf("[Pipeline] Pre-scan done: %d candidates selected", len(scanResults))

		if len(scanResults) == 0 {
			updateJob(jobID, func(j *ScanJob) {
				j.Status = "completed"
				j.Progress = 100
				j.Message = "Tidak ada kandidat yang lolos pre-scan."
				j.Results = []AgentResult{}
				j.EndedAt = time.Now()
			})
			return
		}

		// ── Step 2: Multi-agent analysis (concurrent) ─────────────────────────
		updateJob(jobID, func(j *ScanJob) {
			j.Progress = 82
			j.Message = fmt.Sprintf("Menjalankan analisis multi-agen pada %d kandidat...", len(scanResults))
		})

		agentResults := runAgentsConcurrently(scanResults, func(done, total int) {
			pct := 82 + int(float64(done)/float64(total)*10)
			updateJob(jobID, func(j *ScanJob) {
				j.Progress = pct
				j.Message = fmt.Sprintf("Analisis agen: %d/%d selesai...", done, total)
			})
		})

		log.Printf("[Pipeline] Agent analysis done: %d results", len(agentResults))

		// ── Step 3: Committee AI (Gemini batch) ──────────────────────────────
		updateJob(jobID, func(j *ScanJob) {
			j.Progress = 92
			j.Message = "AI Committee sedang mengevaluasi kandidat terbaik..."
		})

		geminiClient, err := newGeminiClient(ctx)
		if err != nil {
			log.Printf("[Pipeline] Warning: Gemini client failed: %v. Using fallback scores.", err)
			// Fallback: use pre-computed scan scores
			finalResults := assignFallbackScores(agentResults)
			saveResultsToDB(finalResults)
			updateJob(jobID, func(j *ScanJob) {
				j.Status = "completed"
				j.Progress = 100
				j.Message = fmt.Sprintf("Scan selesai (tanpa AI). %d saham teranalisis.", len(finalResults))
				j.Results = finalResults
				j.EndedAt = time.Now()
			})
			return
		}
		defer geminiClient.Close()

		committeeInput := CommitteeInput{
			Candidates:   agentResults,
			MarketRegime: detectMarketRegime(agentResults),
		}

		geminiScores, err := RunCommittee(ctx, geminiClient, committeeInput)
		if err != nil {
			log.Printf("[Pipeline] Warning: Committee failed: %v. Using fallback.", err)
			geminiScores = nil
		}

		// ── Step 4: Merge Gemini scores back to results ───────────────────────
		finalResults := mergeGeminiScores(agentResults, geminiScores)

		// Sort by AI score descending
		sort.Slice(finalResults, func(i, j int) bool {
			return finalResults[i].Score > finalResults[j].Score
		})

		saveResultsToDB(finalResults)

		updateJob(jobID, func(j *ScanJob) {
			j.Status = "completed"
			j.Progress = 100
			j.Message = fmt.Sprintf("Scan selesai! %d saham teranalisis oleh AI.", len(finalResults))
			j.Results = finalResults
			j.EndedAt = time.Now()
		})

		log.Printf("[Pipeline] Full scan completed. %d results.", len(finalResults))
	}()
}

func saveResultsToDB(results []AgentResult) {
	if database.DB == nil {
		log.Println("[Pipeline] Warning: DB connection not initialized, skipping persistence.")
		return
	}

	today := time.Now().Format("2006-01-02")
	for _, res := range results {
		// 1. Upsert stock
		var stock database.Stock
		err := database.DB.Where("ticker = ?", res.Ticker).First(&stock).Error
		if err != nil {
			stock = database.Stock{
				Ticker:    res.Ticker,
				Name:      res.Name,
				Sector:    res.Sector,
				CreatedAt: time.Now(),
			}
			if err := database.DB.Create(&stock).Error; err != nil {
				log.Printf("Failed to insert stock %s: %v", res.Ticker, err)
				continue
			}
		} else {
			if stock.Name == "" || stock.Sector == "" {
				stock.Name = res.Name
				stock.Sector = res.Sector
				database.DB.Save(&stock)
			}
		}

		// Prepare JSON data
		techDataJSON, _ := json.Marshal(map[string]interface{}{
			"price":           res.Price,
			"rsi":             res.Technical.RSI,
			"macd":            res.Technical.MACD,
			"macd_sig":        res.Technical.MACDSig,
			"macd_hist":       res.Technical.MACDHist,
			"adx":             res.Technical.ADX,
			"atr":             res.Technical.ATR,
			"atr_pct":         res.Technical.ATRPct,
			"bb_upper":        res.Technical.BB_Upper,
			"bb_mid":          res.Technical.BB_Mid,
			"bb_lower":        res.Technical.BB_Lower,
			"ema20":           res.Technical.EMA20,
			"ema50":           res.Technical.EMA50,
			"ema200":          res.Technical.EMA200,
			"trend":           res.Technical.Trend,
			"trend_strength":  res.Technical.Strength,
			"target_price":    res.Target1W,
			"stop_loss":       res.StopLoss,
		})

		flowDataJSON, _ := json.Marshal(map[string]interface{}{
			"foreign_flow_trend":    res.Flow.ForeignFlowTrend,
			"bandar_pattern":         res.Flow.BandarPattern,
			"volume_confirmation":    res.Flow.VolumeConfirmation,
			"up_days_with_high_vol":  res.Flow.UpDaysWithHighVol,
		})

		fundDataJSON, _ := json.Marshal(map[string]interface{}{
			"per":        res.Fundamental.PER,
			"pbv":        res.Fundamental.PBV,
			"market_cap": res.Fundamental.MarketCap,
			"grade":      res.Fundamental.Grade,
		})

		riskDataJSON, _ := json.Marshal(map[string]interface{}{
			"atr_pct":         res.Risk.ATRPercent,
			"max_drawdown_20": res.Risk.MaxDrawdown20,
			"volatility":      res.Risk.Volatility,
			"risk_level":      res.Risk.RiskLevel,
			"stop_loss":       res.Risk.StopLoss,
			"risk_reward":     res.Risk.RiskReward,
		})

		var confScore float64
		if res.Confidence == "HIGH" {
			confScore = 85
		} else if res.Confidence == "MEDIUM" {
			confScore = 70
		} else {
			confScore = 50
		}

		var flowScoreVal float64 = 50
		if res.Flow.ForeignFlowTrend == "ACCUMULATION" {
			flowScoreVal = 85
		} else if res.Flow.ForeignFlowTrend == "DISTRIBUTION" {
			flowScoreVal = 20
		}

		var fundScoreVal float64 = 50
		if res.Fundamental.Grade == "STRONG" {
			fundScoreVal = 85
		} else if res.Fundamental.Grade == "FAIR" {
			fundScoreVal = 60
		} else if res.Fundamental.Grade == "WEAK" {
			fundScoreVal = 30
		}

		var riskScoreVal float64 = 50
		if res.Risk.RiskLevel == "LOW" {
			riskScoreVal = 85
		} else if res.Risk.RiskLevel == "MEDIUM" {
			riskScoreVal = 70
		} else if res.Risk.RiskLevel == "HIGH" {
			riskScoreVal = 40
		} else if res.Risk.RiskLevel == "VERY_HIGH" {
			riskScoreVal = 20
		}

		// 2. Upsert stock_scores
		var score database.StockScore
		err = database.DB.Where("stock_id = ? AND date = ?", stock.ID, today).First(&score).Error
		if err != nil {
			score = database.StockScore{
				StockID:          stock.ID,
				Date:             today,
				OpportunityScore: float64(res.Score),
				ConfidenceScore:  confScore,
				TechnicalScore:   res.ScanScore,
				FlowScore:        flowScoreVal,
				NewsScore:        50,
				FundamentalScore: fundScoreVal,
				RiskScore:        riskScoreVal,
				Classification:   res.Recommendation,
				AISummary:        res.Analysis,
				BullCase:         strings.Join(res.Catalysts, "\n"),
				BearCase:         strings.Join(res.Risks, "\n"),
				TechnicalData:    string(techDataJSON),
				FlowData:         string(flowDataJSON),
				FundamentalData:  string(fundDataJSON),
				RiskData:         string(riskDataJSON),
				NewsData:         `{"articles": []}`,
				CreatedAt:        time.Now(),
			}
			database.DB.Create(&score)
		} else {
			score.OpportunityScore = float64(res.Score)
			score.ConfidenceScore = confScore
			score.TechnicalScore = res.ScanScore
			score.FlowScore = flowScoreVal
			score.FundamentalScore = fundScoreVal
			score.RiskScore = riskScoreVal
			score.Classification = res.Recommendation
			score.AISummary = res.Analysis
			score.BullCase = strings.Join(res.Catalysts, "\n")
			score.BearCase = strings.Join(res.Risks, "\n")
			score.TechnicalData = string(techDataJSON)
			score.FlowData = string(flowDataJSON)
			score.FundamentalData = string(fundDataJSON)
			score.RiskData = string(riskDataJSON)
			database.DB.Save(&score)
		}

		// 3. Upsert stock_prices
		var price database.StockPrice
		err = database.DB.Where("stock_id = ? AND date = ?", stock.ID, today).First(&price).Error
		if err != nil {
			price = database.StockPrice{
				StockID: stock.ID,
				Date:    today,
				Open:    res.Price,
				High:    res.High,
				Low:     res.Low,
				Close:   res.Price,
				Volume:  int64(res.Volume),
			}
			database.DB.Create(&price)
		} else {
			price.High = res.High
			price.Low = res.Low
			price.Close = res.Price
			price.Volume = int64(res.Volume)
			database.DB.Save(&price)
		}
	}
	log.Printf("[Pipeline] Persisted %d scan results to database.", len(results))
}

// ──────────────────────────────────────────────────────────────────────────────
// Concurrent Agent Runner
// ──────────────────────────────────────────────────────────────────────────────

func runAgentsConcurrently(scanResults []ScanResult, progressCb func(done, total int)) []AgentResult {
	total := len(scanResults)
	results := make([]AgentResult, total)
	var mu sync.Mutex
	done := 0

	const concurrency = 8
	sem := make(chan struct{}, concurrency)
	var wg sync.WaitGroup

	for i, sr := range scanResults {
		wg.Add(1)
		sem <- struct{}{}
		go func(idx int, s ScanResult) {
			defer wg.Done()
			defer func() { <-sem }()

			ar := RunAllAgents(s)
			mu.Lock()
			results[idx] = ar
			done++
			if progressCb != nil {
				progressCb(done, total)
			}
			mu.Unlock()
		}(i, sr)
	}

	wg.Wait()
	return results
}

// ──────────────────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────────────────

func mergeGeminiScores(agents []AgentResult, scores []GeminiScore) []AgentResult {
	scoreMap := make(map[string]GeminiScore)
	for _, s := range scores {
		scoreMap[s.Ticker] = s
	}

	for i := range agents {
		if gs, ok := scoreMap[agents[i].Ticker]; ok {
			agents[i].Score = gs.Score
			agents[i].Recommendation = gs.Recommendation
			agents[i].Analysis = gs.Analysis
			agents[i].Catalysts = gs.Catalysts
			agents[i].Risks = gs.Risks
			agents[i].Target1W = gs.Target1W
			agents[i].Target1M = gs.Target1M
			agents[i].StopLoss = gs.StopLoss
			agents[i].Confidence = gs.Confidence
		} else {
			// Fallback score from scan score
			agents[i].Score = int(agents[i].ScanScore)
			agents[i].Recommendation = "HOLD"
			agents[i].Confidence = "LOW"
		}
	}
	return agents
}

func assignFallbackScores(agents []AgentResult) []AgentResult {
	for i := range agents {
		agents[i].Score = int(agents[i].ScanScore)
		if agents[i].Score >= 70 {
			agents[i].Recommendation = "BUY"
		} else if agents[i].Score >= 45 {
			agents[i].Recommendation = "HOLD"
		} else {
			agents[i].Recommendation = "AVOID"
		}
		agents[i].Confidence = "LOW"
		agents[i].Analysis = "AI Committee tidak tersedia. Skor berdasarkan technical pre-scan."
		agents[i].StopLoss = agents[i].Risk.StopLoss
	}
	return agents
}

func detectMarketRegime(agents []AgentResult) string {
	if len(agents) == 0 {
		return "UNKNOWN"
	}
	uptrend := 0
	for _, a := range agents {
		if a.Technical.Trend == "UPTREND" {
			uptrend++
		}
	}
	pct := float64(uptrend) / float64(len(agents)) * 100
	if pct >= 60 {
		return "BULL MARKET"
	} else if pct <= 30 {
		return "BEAR MARKET"
	}
	return "SIDEWAYS / MIXED"
}
