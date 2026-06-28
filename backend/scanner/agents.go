package scanner

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"stock-scanner/indicators"
	"stock-scanner/scraper"
	"strings"
	"time"

	"github.com/google/generative-ai-go/genai"
)

// ──────────────────────────────────────────────────────────────────────────────
// Agent Result Types
// ──────────────────────────────────────────────────────────────────────────────

type TechnicalAnalysis struct {
	RSI      float64
	MACD     float64
	MACDSig  float64
	MACDHist float64
	ADX      float64
	ATR      float64
	ATRPct   float64
	BB_Upper float64
	BB_Mid   float64
	BB_Lower float64
	EMA20    float64
	EMA50    float64
	EMA200   float64
	Trend    string // "UPTREND" | "DOWNTREND" | "SIDEWAYS"
	Strength string // "STRONG" | "MODERATE" | "WEAK"
	Summary  string
}

type FlowAnalysis struct {
	ForeignFlowTrend    string // "ACCUMULATION" | "DISTRIBUTION" | "NEUTRAL"
	BandarPattern       string
	VolumeConfirmation  bool
	UpDaysWithHighVol   int
	Summary             string
}

type RiskAnalysis struct {
	ATRPercent    float64
	MaxDrawdown20 float64
	Volatility    float64
	RiskLevel     string // "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH"
	StopLoss      float64
	RiskReward    float64
	Summary       string
}

type FundamentalAnalysis struct {
	PER       float64
	PBV       float64
	MarketCap float64
	Grade     string // "STRONG" | "FAIR" | "WEAK" | "N/A"
	Summary   string
}

type AgentResult struct {
	Ticker      string
	Name        string
	Sector      string
	Price       float64
	ChangePct   float64
	High        float64
	Low         float64
	Volume      float64
	ScanScore   float64
	Technical   TechnicalAnalysis
	Flow        FlowAnalysis
	Risk        RiskAnalysis
	Fundamental FundamentalAnalysis
	// Filled by Committee Agent
	Score          int
	Recommendation string
	Analysis       string
	Catalysts      []string
	Risks          []string
	Target1W       float64
	Target1M       float64
	StopLoss       float64
	Confidence     string
}

// ──────────────────────────────────────────────────────────────────────────────
// Technical Analyst Agent
// ──────────────────────────────────────────────────────────────────────────────

func runTechnicalAgent(sr ScanResult) TechnicalAnalysis {
	ta := TechnicalAnalysis{}

	if len(sr.Prices) < 20 {
		ta.Summary = "Insufficient data for technical analysis"
		return ta
	}

	// RSI(14)
	rsiVals := indicators.RSI(sr.Prices, 14)
	if len(rsiVals) > 0 {
		ta.RSI = rsiVals[len(rsiVals)-1]
	}

	// MACD(12,26,9)
	macd := indicators.MACD(sr.Prices, 12, 26, 9)
	if macd != nil && len(macd.MACD) > 0 {
		ta.MACD = macd.MACD[len(macd.MACD)-1]
		ta.MACDSig = macd.Signal[len(macd.Signal)-1]
		ta.MACDHist = macd.Histogram[len(macd.Histogram)-1]
	}

	// ATR(14)
	if len(sr.Highs) >= 15 && len(sr.Lows) >= 15 {
		atrVals := indicators.ATR(sr.Highs, sr.Lows, sr.Prices, 14)
		if len(atrVals) > 0 {
			ta.ATR = atrVals[len(atrVals)-1]
			if sr.CurrentPrice > 0 {
				ta.ATRPct = (ta.ATR / sr.CurrentPrice) * 100
			}
		}
	}

	// ADX(14)
	if len(sr.Prices) >= 30 {
		adxVals := indicators.ADX(sr.Highs, sr.Lows, sr.Prices, 14)
		if len(adxVals) > 0 {
			ta.ADX = adxVals[len(adxVals)-1]
		}
	}

	// Bollinger Bands(20,2)
	bb := indicators.BollingerBands(sr.Prices, 20, 2.0)
	if bb != nil && len(bb.Upper) > 0 {
		ta.BB_Upper = bb.Upper[len(bb.Upper)-1]
		ta.BB_Mid = bb.Middle[len(bb.Middle)-1]
		ta.BB_Lower = bb.Lower[len(bb.Lower)-1]
	}

	// EMA 20, 50, 200
	ema20 := indicators.EMA(sr.Prices, 20)
	if len(ema20) > 0 {
		ta.EMA20 = ema20[len(ema20)-1]
	}
	if len(sr.Prices) >= 50 {
		ema50 := indicators.EMA(sr.Prices, 50)
		if len(ema50) > 0 {
			ta.EMA50 = ema50[len(ema50)-1]
		}
	}
	if len(sr.Prices) >= 200 {
		ema200 := indicators.EMA(sr.Prices, 200)
		if len(ema200) > 0 {
			ta.EMA200 = ema200[len(ema200)-1]
		}
	}

	// Trend determination
	price := sr.CurrentPrice
	if ta.EMA20 > 0 && ta.EMA50 > 0 {
		if price > ta.EMA20 && ta.EMA20 > ta.EMA50 {
			ta.Trend = "UPTREND"
		} else if price < ta.EMA20 && ta.EMA20 < ta.EMA50 {
			ta.Trend = "DOWNTREND"
		} else {
			ta.Trend = "SIDEWAYS"
		}
	} else {
		ta.Trend = "SIDEWAYS"
	}

	// Strength based on ADX
	switch {
	case ta.ADX >= 40:
		ta.Strength = "STRONG"
	case ta.ADX >= 25:
		ta.Strength = "MODERATE"
	default:
		ta.Strength = "WEAK"
	}

	ta.Summary = fmt.Sprintf("RSI=%.1f | MACD_hist=%.2f | ADX=%.1f(%s) | Trend=%s | ATR=%.1f%%",
		ta.RSI, ta.MACDHist, ta.ADX, ta.Strength, ta.Trend, ta.ATRPct)

	return ta
}

// ──────────────────────────────────────────────────────────────────────────────
// Flow Analyst Agent (Bandarlogi)
// ──────────────────────────────────────────────────────────────────────────────

func runFlowAgent(sr ScanResult) FlowAnalysis {
	fa := FlowAnalysis{}

	if len(sr.Prices) < 5 || len(sr.Volumes) < 5 {
		fa.ForeignFlowTrend = "NEUTRAL"
		fa.Summary = "Insufficient data for flow analysis"
		return fa
	}

	n := len(sr.Prices)
	recentPrices := sr.Prices[n-5:]
	recentVols := sr.Volumes[n-5:]

	priceUp := recentPrices[4] > recentPrices[0]

	var vol5Sum float64
	for _, v := range recentVols {
		vol5Sum += v
	}
	avgVol5 := vol5Sum / 5.0

	// Compare to older avg volume
	oldVols := sr.Volumes
	startIdx := 0
	if len(oldVols) > 25 {
		startIdx = len(oldVols) - 25
	}
	endIdx := len(oldVols) - 5
	if endIdx < startIdx {
		endIdx = startIdx
	}
	oldVolSlice := oldVols[startIdx:endIdx]

	var oldVolSum float64
	for _, v := range oldVolSlice {
		oldVolSum += v
	}
	avgOldVol := 1.0
	if len(oldVolSlice) > 0 {
		avgOldVol = oldVolSum / float64(len(oldVolSlice))
	}

	volRising := avgVol5 > avgOldVol*1.2

	// Count up days with high volume (last 10)
	upDaysHighVol := 0
	for i := n - 10; i < n; i++ {
		if i < 1 || i >= n {
			continue
		}
		if sr.Prices[i] > sr.Prices[i-1] && sr.Volumes[i] > avgOldVol*1.5 {
			upDaysHighVol++
		}
	}
	fa.UpDaysWithHighVol = upDaysHighVol
	fa.VolumeConfirmation = volRising && upDaysHighVol >= 2

	switch {
	case priceUp && volRising && upDaysHighVol >= 3:
		fa.ForeignFlowTrend = "ACCUMULATION"
		fa.BandarPattern = "Institutional accumulation: harga naik dengan volume meningkat"
	case !priceUp && volRising:
		fa.ForeignFlowTrend = "DISTRIBUTION"
		fa.BandarPattern = "Distribution pattern: harga turun dengan volume tinggi"
	default:
		fa.ForeignFlowTrend = "NEUTRAL"
		fa.BandarPattern = "Tidak ada pola institusional yang jelas"
	}

	fa.Summary = fmt.Sprintf("Flow=%s | VolConfirm=%v | UpDaysHighVol=%d | RelVol=%.2f",
		fa.ForeignFlowTrend, fa.VolumeConfirmation, upDaysHighVol, sr.RelVolume)

	return fa
}

// ──────────────────────────────────────────────────────────────────────────────
// Risk Analyst Agent
// ──────────────────────────────────────────────────────────────────────────────

func runRiskAgent(sr ScanResult, ta TechnicalAnalysis) RiskAnalysis {
	ra := RiskAnalysis{}
	ra.ATRPercent = ta.ATRPct

	// Max drawdown (20 days)
	if len(sr.Prices) >= 20 {
		recent := sr.Prices[len(sr.Prices)-20:]
		peak := recent[0]
		maxDD := 0.0
		for _, p := range recent {
			if p > peak {
				peak = p
			}
			if peak > 0 {
				dd := (peak - p) / peak * 100
				if dd > maxDD {
					maxDD = dd
				}
			}
		}
		ra.MaxDrawdown20 = maxDD
	}

	// Annualized volatility (std dev of 20-day returns)
	if len(sr.Prices) >= 21 {
		returns := make([]float64, 20)
		for i := 0; i < 20; i++ {
			idx := len(sr.Prices) - 21 + i
			if sr.Prices[idx] > 0 {
				returns[i] = (sr.Prices[idx+1]-sr.Prices[idx]) / sr.Prices[idx] * 100
			}
		}
		var sumR float64
		for _, r := range returns {
			sumR += r
		}
		meanR := sumR / 20
		var sumSq float64
		for _, r := range returns {
			sumSq += (r - meanR) * (r - meanR)
		}
		ra.Volatility = math.Sqrt(sumSq/20) * math.Sqrt(252)
	}

	// Risk level classification
	switch {
	case ra.ATRPercent < 2 && ra.Volatility < 30:
		ra.RiskLevel = "LOW"
	case ra.ATRPercent < 4 && ra.Volatility < 50:
		ra.RiskLevel = "MEDIUM"
	case ra.ATRPercent < 6 && ra.Volatility < 80:
		ra.RiskLevel = "HIGH"
	default:
		ra.RiskLevel = "VERY_HIGH"
	}

	// Stop loss = current price - 2 ATR
	if ta.ATR > 0 {
		ra.StopLoss = sr.CurrentPrice - 2*ta.ATR
		if ra.StopLoss < sr.CurrentPrice*0.5 {
			ra.StopLoss = sr.CurrentPrice * 0.92
		}
	} else {
		ra.StopLoss = sr.CurrentPrice * 0.92
	}

	// Risk/Reward (target = +3 ATR, risk = -2 ATR)
	if ta.ATR > 0 {
		risk := sr.CurrentPrice - ra.StopLoss
		reward := 3 * ta.ATR
		if risk > 0 {
			ra.RiskReward = reward / risk
		}
	}

	ra.Summary = fmt.Sprintf("Risk=%s | ATR=%.1f%% | MaxDD=%.1f%% | Vol=%.1f%%(ann) | SL=%.0f | RR=%.2f",
		ra.RiskLevel, ra.ATRPercent, ra.MaxDrawdown20, ra.Volatility, ra.StopLoss, ra.RiskReward)

	return ra
}

// ──────────────────────────────────────────────────────────────────────────────
// Fundamental Analyst Agent
// ──────────────────────────────────────────────────────────────────────────────

func runFundamentalAgent(ticker string) FundamentalAnalysis {
	fa := FundamentalAnalysis{}

	summary, err := scraper.FetchQuoteSummary(ticker)
	if err != nil || summary == nil {
		fa.Grade = "N/A"
		fa.Summary = "Tidak dapat mengambil data fundamental"
		return fa
	}

	// Use FinancialData first, fallback to DefaultKeyStatistics
	per := summary.FinancialData.TrailingPE
	pbv := summary.FinancialData.PriceToBook
	mcap := summary.FinancialData.MarketCap

	if per == 0 {
		per = summary.DefaultKeyStatistics.TrailingPE
	}
	if pbv == 0 {
		pbv = summary.DefaultKeyStatistics.PriceToBook
	}

	fa.PER = per
	fa.PBV = pbv
	fa.MarketCap = mcap

	switch {
	case per > 0 && per < 15 && pbv > 0 && pbv < 2:
		fa.Grade = "STRONG"
	case per > 0 && per < 25:
		fa.Grade = "FAIR"
	case per <= 0:
		fa.Grade = "N/A"
	default:
		fa.Grade = "WEAK"
	}

	fa.Summary = fmt.Sprintf("PER=%.1f | PBV=%.2f | MktCap=%.2fT | Grade=%s",
		fa.PER, fa.PBV, fa.MarketCap/1e12, fa.Grade)

	return fa
}

// ──────────────────────────────────────────────────────────────────────────────
// Run All Agents for One Stock
// ──────────────────────────────────────────────────────────────────────────────

func RunAllAgents(sr ScanResult) AgentResult {
	latestHigh := sr.CurrentPrice
	latestLow := sr.CurrentPrice
	if len(sr.Highs) > 0 {
		latestHigh = sr.Highs[len(sr.Highs)-1]
	}
	if len(sr.Lows) > 0 {
		latestLow = sr.Lows[len(sr.Lows)-1]
	}

	result := AgentResult{
		Ticker:    sr.Ticker,
		Name:      sr.Name,
		Sector:    sr.Sector,
		Price:     sr.CurrentPrice,
		ChangePct: sr.ChangePct,
		High:      latestHigh,
		Low:       latestLow,
		Volume:    sr.Volume,
		ScanScore: sr.ScanScore,
	}

	result.Technical = runTechnicalAgent(sr)
	result.Flow = runFlowAgent(sr)
	result.Risk = runRiskAgent(sr, result.Technical)
	result.Fundamental = runFundamentalAgent(sr.Ticker)

	return result
}

// ──────────────────────────────────────────────────────────────────────────────
// Committee Agent — Batch Gemini AI Analysis
// ──────────────────────────────────────────────────────────────────────────────

type CommitteeInput struct {
	Candidates   []AgentResult
	MarketRegime string
}

type GeminiScore struct {
	Ticker         string   `json:"ticker"`
	Score          int      `json:"score"`
	Recommendation string   `json:"recommendation"`
	Analysis       string   `json:"analysis"`
	Catalysts      []string `json:"catalysts"`
	Risks          []string `json:"risks"`
	Target1W       float64  `json:"target_1w"`
	Target1M       float64  `json:"target_1m"`
	StopLoss       float64  `json:"stop_loss"`
	Confidence     string   `json:"confidence"`
}

func buildCommitteePrompt(input CommitteeInput) string {
	var sb strings.Builder

	sb.WriteString("Kamu adalah AI Committee Analyst saham IDX Indonesia.\n")
	sb.WriteString("Committee terdiri dari: Technical Analyst, Flow/Bandarlogi Analyst, Risk Analyst, Fundamental Analyst, dan Portfolio Manager.\n\n")
	sb.WriteString(fmt.Sprintf("**Market Regime saat ini:** %s\n\n", input.MarketRegime))
	sb.WriteString("Berdasarkan data pre-analisis berikut, berikan penilaian FINAL untuk setiap saham.\n\n")

	for i, c := range input.Candidates {
		sb.WriteString(fmt.Sprintf("=== #%d %s (%s) | Sektor: %s ===\n", i+1, c.Ticker, c.Name, c.Sector))
		sb.WriteString(fmt.Sprintf("Harga: Rp %.0f | Change: %+.2f%% | ScanScore: %.1f\n", c.Price, c.ChangePct, c.ScanScore))
		sb.WriteString(fmt.Sprintf("TECHNICAL: %s\n", c.Technical.Summary))
		sb.WriteString(fmt.Sprintf("FLOW: %s\n", c.Flow.Summary))
		sb.WriteString(fmt.Sprintf("RISK: %s\n", c.Risk.Summary))
		sb.WriteString(fmt.Sprintf("FUNDAMENTAL: %s\n", c.Fundamental.Summary))
		sb.WriteString("\n")
	}

	sb.WriteString(`
Berikan output dalam format JSON array (HANYA JSON, tanpa teks tambahan):
[
  {
    "ticker": "XXXX",
    "score": 85,
    "recommendation": "BUY",
    "analysis": "Analisis singkat 2-3 kalimat dalam Bahasa Indonesia.",
    "catalysts": ["Catalyst utama 1", "Catalyst 2"],
    "risks": ["Risiko 1", "Risiko 2"],
    "target_1w": 1250,
    "target_1m": 1350,
    "stop_loss": 1100,
    "confidence": "HIGH"
  }
]

Panduan:
- score 80-100 + recommendation "BUY": trend solid, volume konfirmasi, RR baik
- score 60-79 + recommendation "BUY": potensi ada, perlu konfirmasi
- score 40-59 + recommendation "HOLD": signal tidak jelas
- score 0-39 + recommendation "AVOID": distribusi atau downtrend
- confidence: HIGH (>80%), MEDIUM (60-80%), LOW (<60%)
`)

	return sb.String()
}

func RunCommittee(ctx context.Context, client *genai.Client, input CommitteeInput) ([]GeminiScore, error) {
	prompt := buildCommitteePrompt(input)

	model := client.GenerativeModel("gemini-2.0-flash")
	model.SetTemperature(0.2)
	model.ResponseMIMEType = "application/json"

	var lastErr error
	for attempt := 0; attempt < 3; attempt++ {
		if attempt > 0 {
			time.Sleep(time.Duration(attempt*3) * time.Second)
		}

		resp, err := model.GenerateContent(ctx, genai.Text(prompt))
		if err != nil {
			lastErr = err
			continue
		}

		if len(resp.Candidates) == 0 || len(resp.Candidates[0].Content.Parts) == 0 {
			lastErr = fmt.Errorf("empty response from Gemini")
			continue
		}

		var rawJSON string
		for _, part := range resp.Candidates[0].Content.Parts {
			if txt, ok := part.(genai.Text); ok {
				rawJSON += string(txt)
			}
		}

		scores, err := parseGeminiScores(rawJSON)
		if err != nil {
			lastErr = err
			continue
		}

		return scores, nil
	}

	return nil, fmt.Errorf("Gemini committee failed after 3 attempts: %w", lastErr)
}

func parseGeminiScores(rawJSON string) ([]GeminiScore, error) {
	// Strip markdown code blocks if present
	raw := strings.TrimSpace(rawJSON)
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	raw = strings.TrimSpace(raw)

	var scores []GeminiScore
	if err := json.Unmarshal([]byte(raw), &scores); err != nil {
		return nil, fmt.Errorf("failed to parse Gemini JSON: %w\nRaw: %s", err, raw[:min(200, len(raw))])
	}

	return scores, nil
}
