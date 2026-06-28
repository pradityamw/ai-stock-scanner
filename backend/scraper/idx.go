package scraper

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

var idxHeaders = map[string]string{
	"User-Agent":      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
	"Accept":          "application/json, text/plain, */*",
	"Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
	"Referer":         "https://www.idx.co.id/",
	"Origin":          "https://www.idx.co.id",
}

type ForeignFlowEntry struct {
	Ticker      string  `json:"ticker"`
	TickerFull  string  `json:"ticker_full"`
	ForeignBuy  float64 `json:"foreign_buy"`
	ForeignSell float64 `json:"foreign_sell"`
	ForeignNet  float64 `json:"foreign_net"`
	Signal      string  `json:"signal"` // BUY | SELL | NEUTRAL
}

type ForeignFlowData struct {
	Date       string             `json:"date"`
	Entries    []ForeignFlowEntry `json:"entries"`
	TopBuyers  []ForeignFlowEntry `json:"top_buyers"`
	TopSellers []ForeignFlowEntry `json:"top_sellers"`
	TotalNet   float64            `json:"total_net"`
	FetchedAt  string             `json:"fetched_at"`
}

var (
	flowCache   *ForeignFlowData
	flowCacheAt time.Time
	flowMutex   sync.RWMutex
	idxClient   = &http.Client{Timeout: 12 * time.Second}
)

const flowCacheTTL = 1 * time.Hour

func getFlowCached() *ForeignFlowData {
	flowMutex.RLock()
	defer flowMutex.RUnlock()
	if flowCache != nil && time.Since(flowCacheAt) < flowCacheTTL {
		return flowCache
	}
	return nil
}

func setFlowCache(data *ForeignFlowData) {
	flowMutex.Lock()
	defer flowMutex.Unlock()
	flowCache = data
	flowCacheAt = time.Now()
}

func doIdxRequest(urlStr string) ([]byte, error) {
	req, err := http.NewRequest("GET", urlStr, nil)
	if err != nil {
		return nil, err
	}
	for k, v := range idxHeaders {
		req.Header.Set(k, v)
	}

	resp, err := idxClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("idx api returned status %d", resp.StatusCode)
	}

	return io.ReadAll(resp.Body)
}

func fetchFromIDXPrimary(dateStr string) ([]ForeignFlowEntry, error) {
	urlStr := fmt.Sprintf("https://www.idx.co.id/primary/TradingSummary/GetForeignSummaryByDate?language=id-id&start=0&length=9999&date=%s", dateStr)
	body, err := doIdxRequest(urlStr)
	if err != nil {
		return nil, err
	}

	var result struct {
		Data []map[string]interface{} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		// Try uppercase Data
		var resultUpper struct {
			Data []map[string]interface{} `json:"Data"`
		}
		if err2 := json.Unmarshal(body, &resultUpper); err2 == nil {
			result.Data = resultUpper.Data
		} else {
			return nil, err
		}
	}

	if len(result.Data) == 0 {
		return nil, fmt.Errorf("empty primary data for date %s", dateStr)
	}

	return parseIdxRows(result.Data), nil
}

func fetchFromIDXSnapshot() ([]ForeignFlowEntry, error) {
	urlStr := "https://www.idx.co.id/primary/StockData/GetAllStockSnapshot?language=id-id&start=0&length=9999"
	body, err := doIdxRequest(urlStr)
	if err != nil {
		return nil, err
	}

	var result struct {
		Data []map[string]interface{} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		var resultUpper struct {
			Data []map[string]interface{} `json:"Data"`
		}
		if err2 := json.Unmarshal(body, &resultUpper); err2 == nil {
			result.Data = resultUpper.Data
		} else {
			return nil, err
		}
	}

	if len(result.Data) == 0 {
		return nil, fmt.Errorf("empty snapshot data")
	}

	return parseIdxRows(result.Data), nil
}

func fetchFromIDXListedCompany() ([]ForeignFlowEntry, error) {
	urlStr := "https://www.idx.co.id/primary/ListedCompany/GetStockWithForeign?language=id-id&start=0&length=9999"
	body, err := doIdxRequest(urlStr)
	if err != nil {
		return nil, err
	}

	var result struct {
		Data []map[string]interface{} `json:"data"`
	}
	if err := json.Unmarshal(body, &result); err != nil {
		var resultUpper struct {
			Data []map[string]interface{} `json:"Data"`
		}
		if err2 := json.Unmarshal(body, &resultUpper); err2 == nil {
			result.Data = resultUpper.Data
		} else {
			return nil, err
		}
	}

	if len(result.Data) == 0 {
		return nil, fmt.Errorf("empty listed company data")
	}

	return parseIdxRows(result.Data), nil
}

func parseIdxRows(rows []map[string]interface{}) []ForeignFlowEntry {
	var entries []ForeignFlowEntry
	for _, row := range rows {
		ticker, _ := getStringField(row, "StockCode", "stockCode", "code")
		ticker = strings.TrimSpace(ticker)
		if ticker == "" {
			continue
		}

		fBuy := getFloatField(row, "ForeignBuy", "foreignBuy", "FBuy")
		fSell := getFloatField(row, "ForeignSell", "foreignSell", "FSell")
		fNet := fBuy - fSell

		var signal string
		if fNet > 1_000_000_000 {
			signal = "BUY"
		} else if fNet < -1_000_000_000 {
			signal = "SELL"
		} else {
			signal = "NEUTRAL"
		}

		entries = append(entries, ForeignFlowEntry{
			Ticker:      ticker,
			TickerFull:  ticker + ".JK",
			ForeignBuy:  fBuy,
			ForeignSell: fSell,
			ForeignNet:  fNet,
			Signal:      signal,
		})
	}
	return entries
}

func getStringField(m map[string]interface{}, keys ...string) (string, bool) {
	for _, key := range keys {
		if val, exists := m[key]; exists && val != nil {
			if str, ok := val.(string); ok {
				return str, true
			}
		}
	}
	return "", false
}

func getFloatField(m map[string]interface{}, keys ...string) float64 {
	for _, key := range keys {
		if val, exists := m[key]; exists && val != nil {
			switch v := val.(type) {
			case float64:
				return v
			case float32:
				return float64(v)
			case int:
				return float64(v)
			case int64:
				return float64(v)
			case string:
				parsed, err := strconv.ParseFloat(v, 64)
				if err == nil {
					return parsed
				}
			}
		}
	}
	return 0
}

func FetchIDXForeignFlow(dateStr string) (*ForeignFlowData, error) {
	// 1. Check cache
	if dateStr == "" {
		if cached := getFlowCached(); cached != nil {
			return cached, nil
		}
	}

	today := dateStr
	if today == "" {
		today = time.Now().Format("2006-01-02")
	}

	var entries []ForeignFlowEntry
	var activeDate = today
	var err error

	// Try Strategy 1: Check primary summary looking back up to 5 days
	baseTime := time.Now()
	if dateStr != "" {
		t, err := time.Parse("2006-01-02", dateStr)
		if err == nil {
			baseTime = t
		}
	}

	for i := 0; i < 5; i++ {
		checkDate := baseTime.AddDate(0, 0, -i).Format("2006-01-02")
		entries, err = fetchFromIDXPrimary(checkDate)
		if err == nil && len(entries) > 0 {
			activeDate = checkDate
			log.Printf("[IDX Scraper] Found foreign summary data for date: %s", activeDate)
			break
		}
	}

	// Fallback to Strategy 2 (Snapshot)
	if len(entries) == 0 {
		entries, err = fetchFromIDXSnapshot()
		if err == nil && len(entries) > 0 {
			log.Println("[IDX Scraper] Found foreign data via Snapshot Strategy")
		}
	}

	// Fallback to Strategy 3 (Listed Company)
	if len(entries) == 0 {
		entries, err = fetchFromIDXListedCompany()
		if err == nil && len(entries) > 0 {
			log.Println("[IDX Scraper] Found foreign data via Listed Company Strategy")
		}
	}

	if len(entries) == 0 {
		empty := &ForeignFlowData{
			Date:      today,
			Entries:   []ForeignFlowEntry{},
			TotalNet:  0,
			FetchedAt: time.Now().Format(time.RFC3339),
		}
		if dateStr == "" {
			setFlowCache(empty)
		}
		return empty, err
	}

	// Calculate net summaries
	var totalNet float64
	for _, e := range entries {
		totalNet += e.ForeignNet
	}

	// Sort entries by net flow for top buyers / sellers
	// Keep entries order unchanged for lookup, but sort copy
	sorted := make([]ForeignFlowEntry, len(entries))
	copy(sorted, entries)

	// Sort descending
	for i := 0; i < len(sorted); i++ {
		for j := i + 1; j < len(sorted); j++ {
			if sorted[i].ForeignNet < sorted[j].ForeignNet {
				sorted[i], sorted[j] = sorted[j], sorted[i]
			}
		}
	}

	var topBuyers []ForeignFlowEntry
	var topSellers []ForeignFlowEntry

	if len(sorted) > 0 {
		limit := 10
		if len(sorted) < 10 {
			limit = len(sorted)
		}
		topBuyers = sorted[:limit]

		// Reverse for sellers
		sellerSlice := make([]ForeignFlowEntry, len(sorted))
		copy(sellerSlice, sorted)
		// Reverse it
		for i, j := 0, len(sellerSlice)-1; i < j; i, j = i+1, j-1 {
			sellerSlice[i], sellerSlice[j] = sellerSlice[j], sellerSlice[i]
		}
		topSellers = sellerSlice[:limit]
	}

	result := &ForeignFlowData{
		Date:       activeDate,
		Entries:    entries,
		TopBuyers:  topBuyers,
		TopSellers: topSellers,
		TotalNet:   totalNet,
		FetchedAt:  time.Now().Format(time.RFC3339),
	}

	if dateStr == "" {
		setFlowCache(result)
	}

	return result, nil
}

func GetTickerForeignSignal(data *ForeignFlowData, ticker string) (string, float64, bool) {
	clean := strings.ReplaceAll(ticker, ".JK", "")
	clean = strings.ToUpper(clean)

	for _, e := range data.Entries {
		if strings.ToUpper(e.Ticker) == clean || strings.ToUpper(e.TickerFull) == strings.ToUpper(ticker) {
			return e.Signal, e.ForeignNet, true
		}
	}

	return "UNKNOWN", 0, false
}
