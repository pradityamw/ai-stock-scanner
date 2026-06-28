package scanner

import (
	"log"
	"math"
	"sort"
	"stock-scanner/scraper"
	"sync"
	"time"
)

type ScanResult struct {
	Ticker        string
	Name          string
	Sector        string
	CurrentPrice  float64
	ChangePct     float64
	Volume        float64
	RelVolume     float64
	MomentumScore float64
	ScanScore     float64
	Breakout      bool
	VolumeSpike   bool
	LiqGrade      string
	AvgDailyValue float64
	Prices        []float64
	Highs         []float64
	Lows          []float64
	Volumes       []float64
}

func getLiquidityGrade(avgDailyValue, price float64) string {
	if price < 50 {
		return "D"
	}
	if avgDailyValue >= 50_000_000_000 {
		return "A"
	}
	if avgDailyValue >= 10_000_000_000 {
		return "B"
	}
	if avgDailyValue >= 2_000_000_000 {
		return "C"
	}
	return "D"
}

func preFilterByLiquidity(stocks []StockRegistryItem) map[string]bool {
	const chunkSize = 20
	passed := make(map[string]bool)
	var mu sync.Mutex
	var wg sync.WaitGroup

	for i := 0; i < len(stocks); i += chunkSize {
		chunk := stocks[i:]
		if len(chunk) > chunkSize {
			chunk = chunk[:chunkSize]
		}

		wg.Add(1)
		go func(chunk []StockRegistryItem) {
			defer wg.Done()
			for _, s := range chunk {
				q, err := scraper.FetchQuote(s.Ticker)
				if err != nil || q == nil {
					mu.Lock()
					passed[s.Ticker] = true // safe fallback
					mu.Unlock()
					continue
				}
				price := q.RegularMarketPrice
				avgVol := q.AverageDailyVolume10Day
				estVal := price * avgVol

				if price >= 50 && estVal >= 1_500_000_000 {
					mu.Lock()
					passed[s.Ticker] = true
					mu.Unlock()
				}
			}
		}(chunk)
	}

	wg.Wait()
	return passed
}

// ScanAllStocks runs a concurrent pre-scan of all IDX stocks and returns the top candidates.
func ScanAllStocks(progressCallback func(pct int, msg string)) ([]ScanResult, error) {
	stocks := IDX_STOCK_UNIVERSE
	total := len(stocks)
	var results []ScanResult
	var mu sync.Mutex

	if progressCallback != nil {
		progressCallback(2, "Pre-filtering "+itoa(total)+" tickers...")
	}

	// Step 0: Fast bulk quote pre-filter
	liquidTickers := preFilterByLiquidity(stocks)

	var filteredStocks []StockRegistryItem
	for _, s := range stocks {
		if liquidTickers[s.Ticker] {
			filteredStocks = append(filteredStocks, s)
		}
	}

	log.Printf("[Scanner] Pre-filter: %d/%d tickers passed liquidity gate", len(filteredStocks), total)

	if progressCallback != nil {
		progressCallback(8, "Fetching history for "+itoa(len(filteredStocks))+" liquid candidates...")
	}

	// Step 1: Fetch 210-day history for liquid candidates concurrently
	startDate := time.Now().AddDate(0, 0, -210).Format("2006-01-02")
	endDate := time.Now().Format("2006-01-02")

	const chunkSize = 12
	for i := 0; i < len(filteredStocks); i += chunkSize {
		chunk := filteredStocks[i:]
		if len(chunk) > chunkSize {
			chunk = chunk[:chunkSize]
		}

		if progressCallback != nil {
			pct := 8 + int(float64(i)/float64(len(filteredStocks))*70)
			end := i + chunkSize
			if end > len(filteredStocks) {
				end = len(filteredStocks)
			}
			progressCallback(pct, "Scanning "+itoa(i+1)+"–"+itoa(end)+" / "+itoa(len(filteredStocks))+"...")
		}

		var wg sync.WaitGroup
		for _, stock := range chunk {
			wg.Add(1)
			go func(s StockRegistryItem) {
				defer wg.Done()

				history, err := scraper.FetchHistorical(s.Ticker, startDate, endDate)
				if err != nil || len(history) < 20 {
					return
				}

				prices := make([]float64, 0, len(history))
				highs := make([]float64, 0, len(history))
				lows := make([]float64, 0, len(history))
				volumes := make([]float64, 0, len(history))

				for _, h := range history {
					if h.Close > 0 {
						prices = append(prices, h.Close)
						highs = append(highs, h.High)
						lows = append(lows, h.Low)
						volumes = append(volumes, h.Volume)
					}
				}

				if len(prices) < 20 {
					return
				}

				latestClose := prices[len(prices)-1]
				prevClose := prices[len(prices)-2]
				priceChangePct := ((latestClose - prevClose) / prevClose) * 100

				// Liquidity gate
				valSlice := prices[len(prices)-20:]
				volSlice := volumes[len(volumes)-20:]
				var valSum float64
				for i, p := range valSlice {
					valSum += p * volSlice[i]
				}
				avgDailyValue := valSum / float64(len(valSlice))
				liqGrade := getLiquidityGrade(avgDailyValue, latestClose)
				if liqGrade == "D" {
					return
				}

				// Volume metrics
				vol20Slice := volumes[max(0, len(volumes)-21) : len(volumes)-1]
				var vol20Sum float64
				for _, v := range vol20Slice {
					vol20Sum += v
				}
				avgVol20 := 0.0
				if len(vol20Slice) > 0 {
					avgVol20 = vol20Sum / float64(len(vol20Slice))
				}

				volumeToday := volumes[len(volumes)-1]
				relVol := 1.0
				if avgVol20 > 0 {
					relVol = volumeToday / avgVol20
				}
				volumeSpike := relVol > 2.0

				// Momentum
				ret1d := priceChangePct
				ret5d := 0.0
				if len(prices) >= 6 {
					ret5d = ((latestClose - prices[len(prices)-6]) / prices[len(prices)-6]) * 100
				}
				ret20d := 0.0
				if len(prices) >= 21 {
					ret20d = ((latestClose - prices[len(prices)-21]) / prices[len(prices)-21]) * 100
				}
				momentumScore := (ret1d * 0.5) + (ret5d * 0.3) + (ret20d * 0.2)

				// Breakout
				lookback := min(60, len(highs))
				highSlice := highs[len(highs)-lookback : len(highs)-2]
				resistance60d := latestClose
				if len(highSlice) > 0 {
					resistance60d = maxFloat(highSlice...)
				}
				breakout := latestClose > resistance60d && relVol > 1.5

				// Scan Score
				scanScore := 0.0
				scanScore += math.Min(math.Max(ret1d*5, 0), 25)
				scanScore += math.Min(relVol*8, 25)
				scanScore += math.Min(math.Max(momentumScore*2, 0), 20)
				if breakout {
					scanScore += 15
				}
				if volumeSpike {
					scanScore += 10
				}
				if liqGrade == "A" {
					scanScore += 5
				} else if liqGrade == "B" {
					scanScore += 2
				}

				mu.Lock()
				results = append(results, ScanResult{
					Ticker:        s.Ticker,
					Name:          s.Name,
					Sector:        s.Sector,
					CurrentPrice:  latestClose,
					ChangePct:     priceChangePct,
					Volume:        volumeToday,
					RelVolume:     relVol,
					MomentumScore: momentumScore,
					ScanScore:     scanScore,
					Breakout:      breakout,
					VolumeSpike:   volumeSpike,
					LiqGrade:      liqGrade,
					AvgDailyValue: avgDailyValue,
					Prices:        prices,
					Highs:         highs,
					Lows:          lows,
					Volumes:       volumes,
				})
				mu.Unlock()
			}(stock)
		}
		wg.Wait()
	}

	if progressCallback != nil {
		progressCallback(80, "Pre-scan complete. Sorting candidates...")
	}

	sort.Slice(results, func(i, j int) bool {
		return results[i].ScanScore > results[j].ScanScore
	})

	const maxCandidates = 30
	if len(results) > maxCandidates {
		results = results[:maxCandidates]
	}

	return results, nil
}

// helpers
func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	neg := false
	if n < 0 {
		neg = true
		n = -n
	}
	buf := make([]byte, 20)
	pos := len(buf)
	for n > 0 {
		pos--
		buf[pos] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		pos--
		buf[pos] = '-'
	}
	return string(buf[pos:])
}

func maxFloat(vals ...float64) float64 {
	if len(vals) == 0 {
		return 0
	}
	m := vals[0]
	for _, v := range vals[1:] {
		if v > m {
			m = v
		}
	}
	return m
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
