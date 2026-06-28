package scraper

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sync"
	"time"
)

type CacheItem struct {
	Data      interface{}
	ExpiresAt time.Time
}

var (
	yahooCache sync.Map
	client     = &http.Client{Timeout: 8 * time.Second}
)

const (
	ttlQuote        = 1 * time.Minute
	ttlQuoteSummary = 10 * time.Minute
	ttlHistorical   = 30 * time.Minute
	ttlSearch       = 15 * time.Minute
)

func getFromCache(key string) (interface{}, bool) {
	val, ok := yahooCache.Load(key)
	if !ok {
		return nil, false
	}
	item := val.(CacheItem)
	if time.Now().After(item.ExpiresAt) {
		yahooCache.Delete(key)
		return nil, false
	}
	return item.Data, true
}

func setToCache(key string, data interface{}, ttl time.Duration) {
	yahooCache.Store(key, CacheItem{
		Data:      data,
		ExpiresAt: time.Now().Add(ttl),
	})
}

// YahooQuote represents the quote model we need
type YahooQuote struct {
	Symbol                     string  `json:"symbol"`
	RegularMarketPrice         float64 `json:"regularMarketPrice"`
	RegularMarketChangePercent float64 `json:"regularMarketChangePercent"`
	RegularMarketPreviousClose float64 `json:"regularMarketPreviousClose"`
	AverageDailyVolume10Day    float64 `json:"averageDailyVolume10Day"`
	LongName                   string  `json:"longName"`
	ShortName                  string  `json:"shortName"`
	Sector                     string  `json:"sector"`
	Industry                   string  `json:"industry"`
	MarketCap                  float64 `json:"marketCap"`
}

// FetchQuote fetches quote data for a symbol
func FetchQuote(symbol string) (*YahooQuote, error) {
	cacheKey := "quote:" + symbol
	if val, ok := getFromCache(cacheKey); ok {
		return val.(*YahooQuote), nil
	}

	urlStr := fmt.Sprintf("https://query1.finance.yahoo.com/v7/finance/quote?symbols=%s", url.QueryEscape(symbol))
	resp, err := client.Get(urlStr)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("yahoo quote API returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var result struct {
		QuoteResponse struct {
			Result []struct {
				Symbol                     string  `json:"symbol"`
				RegularMarketPrice         float64 `json:"regularMarketPrice"`
				RegularMarketChangePercent float64 `json:"regularMarketChangePercent"`
				RegularMarketPreviousClose float64 `json:"regularMarketPreviousClose"`
				AverageDailyVolume10Day    float64 `json:"averageDailyVolume10Day"`
				LongName                   string  `json:"longName"`
				ShortName                  string  `json:"shortName"`
				Sector                     string  `json:"sector"`
				Industry                   string  `json:"industry"`
				MarketCap                  float64 `json:"marketCap"`
			} `json:"result"`
		} `json:"quoteResponse"`
	}

	if err := json.Unmarshal(body, &result); err != nil {
		return nil, err
	}

	if len(result.QuoteResponse.Result) == 0 {
		return nil, fmt.Errorf("no quote results for symbol %s", symbol)
	}

	q := &YahooQuote{
		Symbol:                     result.QuoteResponse.Result[0].Symbol,
		RegularMarketPrice:         result.QuoteResponse.Result[0].RegularMarketPrice,
		RegularMarketChangePercent: result.QuoteResponse.Result[0].RegularMarketChangePercent,
		RegularMarketPreviousClose: result.QuoteResponse.Result[0].RegularMarketPreviousClose,
		AverageDailyVolume10Day:    result.QuoteResponse.Result[0].AverageDailyVolume10Day,
		LongName:                   result.QuoteResponse.Result[0].LongName,
		ShortName:                  result.QuoteResponse.Result[0].ShortName,
		Sector:                     result.QuoteResponse.Result[0].Sector,
		Industry:                   result.QuoteResponse.Result[0].Industry,
		MarketCap:                  result.QuoteResponse.Result[0].MarketCap,
	}

	setToCache(cacheKey, q, ttlQuote)
	return q, nil
}

type HistoricalItem struct {
	Date   string
	Open   float64
	High   float64
	Low    float64
	Close  float64
	Volume float64
}

// FetchHistorical fetches daily historical prices
func FetchHistorical(symbol string, startDate, endDate string) ([]HistoricalItem, error) {
	cacheKey := fmt.Sprintf("historical:%s:%s:%s", symbol, startDate, endDate)
	if val, ok := getFromCache(cacheKey); ok {
		return val.([]HistoricalItem), nil
	}

	// Parse dates to unix timestamps
	t1, err := time.Parse("2006-01-02", startDate)
	if err != nil {
		return nil, err
	}
	t2, err := time.Parse("2006-01-02", endDate)
	if err != nil {
		return nil, err
	}

	urlStr := fmt.Sprintf("https://query1.finance.yahoo.com/v8/finance/chart/%s?period1=%d&period2=%d&interval=1d",
		url.QueryEscape(symbol), t1.Unix(), t2.Unix())

	resp, err := client.Get(urlStr)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("yahoo chart API returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var result struct {
		Chart struct {
			Result []struct {
				Timestamp []int64 `json:"timestamp"`
				Indicators struct {
					Quote []struct {
						Open   []interface{} `json:"open"`
						High   []interface{} `json:"high"`
						Low    []interface{} `json:"low"`
						Close  []interface{} `json:"close"`
						Volume []interface{} `json:"volume"`
					} `json:"quote"`
				} `json:"indicators"`
			} `json:"result"`
		} `json:"chart"`
	}

	if err := json.Unmarshal(body, &result); err != nil {
		return nil, err
	}

	if len(result.Chart.Result) == 0 {
		return nil, fmt.Errorf("no historical results for symbol %s", symbol)
	}

	res := result.Chart.Result[0]
	if len(res.Timestamp) == 0 || len(res.Indicators.Quote) == 0 {
		return nil, fmt.Errorf("empty historical data arrays for symbol %s", symbol)
	}

	q := res.Indicators.Quote[0]
	var items []HistoricalItem

	for idx, ts := range res.Timestamp {
		// Filter out null values
		if q.Close[idx] == nil || q.Open[idx] == nil || q.High[idx] == nil || q.Low[idx] == nil || q.Volume[idx] == nil {
			continue
		}

		cVal := parseFloat(q.Close[idx])
		oVal := parseFloat(q.Open[idx])
		hVal := parseFloat(q.High[idx])
		lVal := parseFloat(q.Low[idx])
		vVal := parseFloat(q.Volume[idx])

		t := time.Unix(ts, 0).UTC()
		items = append(items, HistoricalItem{
			Date:   t.Format("2006-01-02"),
			Open:   oVal,
			High:   hVal,
			Low:    lVal,
			Close:  cVal,
			Volume: vVal,
		})
	}

	setToCache(cacheKey, items, ttlHistorical)
	return items, nil
}

func parseFloat(v interface{}) float64 {
	if v == nil {
		return 0
	}
	switch val := v.(type) {
	case float64:
		return val
	case float32:
		return float64(val)
	case int:
		return float64(val)
	case int64:
		return float64(val)
	}
	return 0
}

// QuoteSummary represents a subset of yahoo modules
type QuoteSummary struct {
	DefaultKeyStatistics struct {
		TrailingPE     float64 `json:"trailingPE"`
		PriceToBook    float64 `json:"priceToBook"`
		ReturnOnEquity float64 `json:"returnOnEquity"`
	} `json:"defaultKeyStatistics"`
	FinancialData struct {
		MarketCap      float64 `json:"marketCap"`
		RevenueGrowth  float64 `json:"revenueGrowth"`
		DebtToEquity   float64 `json:"debtToEquity"`
		TotalCash      float64 `json:"totalCash"`
		CurrentPrice   float64 `json:"currentPrice"`
		TrailingPE     float64 `json:"trailingPE"`
		PriceToBook    float64 `json:"priceToBook"`
		ReturnOnEquity float64 `json:"returnOnEquity"`
	} `json:"financialData"`
	Earnings struct {
		EarningsChart struct {
			Quarterly []struct {
				Date   string  `json:"date"`
				Actual float64 `json:"actual"`
				Growth float64 `json:"growth"`
			} `json:"quarterly"`
		} `json:"earningsChart"`
	} `json:"earnings"`
	CashflowStatementHistory struct {
		CashflowStatements []struct {
			OperatingCashflow  float64 `json:"operatingCashflow"`
			CapitalExpenditures float64 `json:"capitalExpenditures"`
		} `json:"cashflowStatements"`
	} `json:"cashflowStatementHistory"`
	IncomeStatementHistory struct {
		IncomeStatementHistory []struct {
			NetIncome       float64 `json:"netIncome"`
			OperatingIncome float64 `json:"operatingIncome"`
		} `json:"incomeStatementHistory"`
	} `json:"incomeStatementHistory"`
	BalanceSheetHistory struct {
		BalanceSheetStatements []struct {
			TotalAssets            float64 `json:"totalAssets"`
			TotalCurrentLiabilities float64 `json:"totalCurrentLiabilities"`
			Cash                   float64 `json:"cash"`
		} `json:"balanceSheetStatements"`
	} `json:"balanceSheetHistory"`
}

// FetchQuoteSummary fetches modules for fundamentals
func FetchQuoteSummary(symbol string) (*QuoteSummary, error) {
	cacheKey := "summary:" + symbol
	if val, ok := getFromCache(cacheKey); ok {
		return val.(*QuoteSummary), nil
	}

	modules := "financialData,earnings,defaultKeyStatistics,cashflowStatementHistory,incomeStatementHistory,balanceSheetHistory"
	urlStr := fmt.Sprintf("https://query1.finance.yahoo.com/v10/finance/quoteSummary/%s?modules=%s", url.QueryEscape(symbol), modules)

	resp, err := client.Get(urlStr)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("yahoo summary API returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	// Dynamic parsing since yahoo JSON format is {"raw": X, "fmt": "Y"} for numbers
	var rawJSON map[string]interface{}
	if err := json.Unmarshal(body, &rawJSON); err != nil {
		return nil, err
	}

	quoteSummaryJSON, ok := rawJSON["quoteSummary"].(map[string]interface{})
	if !ok {
		return nil, fmt.Errorf("invalid quoteSummary format")
	}

	resultArr, ok := quoteSummaryJSON["result"].([]interface{})
	if !ok || len(resultArr) == 0 {
		return nil, fmt.Errorf("no summary results")
	}

	resMap, ok := resultArr[0].(map[string]interface{})
	if !ok {
		return nil, fmt.Errorf("invalid result format")
	}

	var summary QuoteSummary
	// Helpers to safely extract deep fields
	summary.DefaultKeyStatistics.TrailingPE = extractRawValue(resMap, "defaultKeyStatistics", "trailingPE")
	summary.DefaultKeyStatistics.PriceToBook = extractRawValue(resMap, "defaultKeyStatistics", "priceToBook")
	summary.DefaultKeyStatistics.ReturnOnEquity = extractRawValue(resMap, "defaultKeyStatistics", "returnOnEquity")

	summary.FinancialData.MarketCap = extractRawValue(resMap, "financialData", "marketCap")
	summary.FinancialData.RevenueGrowth = extractRawValue(resMap, "financialData", "revenueGrowth")
	summary.FinancialData.DebtToEquity = extractRawValue(resMap, "financialData", "debtToEquity")
	summary.FinancialData.TotalCash = extractRawValue(resMap, "financialData", "totalCash")
	summary.FinancialData.CurrentPrice = extractRawValue(resMap, "financialData", "currentPrice")
	summary.FinancialData.TrailingPE = extractRawValue(resMap, "financialData", "trailingPE")
	summary.FinancialData.PriceToBook = extractRawValue(resMap, "financialData", "priceToBook")
	summary.FinancialData.ReturnOnEquity = extractRawValue(resMap, "financialData", "returnOnEquity")

	// Parse quarterly earnings growth
	if earnings, ok := resMap["earnings"].(map[string]interface{}); ok {
		if chart, ok := earnings["earningsChart"].(map[string]interface{}); ok {
			if quarterly, ok := chart["quarterly"].([]interface{}); ok {
				for _, q := range quarterly {
					if qMap, ok := q.(map[string]interface{}); ok {
						dateVal, _ := qMap["date"].(string)
						actualVal := extractRawValueDirect(qMap, "actual")
						growthVal := extractRawValueDirect(qMap, "growth")

						summary.Earnings.EarningsChart.Quarterly = append(summary.Earnings.EarningsChart.Quarterly, struct {
							Date   string  `json:"date"`
							Actual float64 `json:"actual"`
							Growth float64 `json:"growth"`
						}{Date: dateVal, Actual: actualVal, Growth: growthVal})
					}
				}
			}
		}
	}

	// Parse cashflowStatementHistory
	if cfHist, ok := resMap["cashflowStatementHistory"].(map[string]interface{}); ok {
		if cfStmts, ok := cfHist["cashflowStatements"].([]interface{}); ok {
			for _, s := range cfStmts {
				if sMap, ok := s.(map[string]interface{}); ok {
					opCash := extractRawValueDirect(sMap, "operatingCashflow")
					capEx := extractRawValueDirect(sMap, "capitalExpenditures")
					summary.CashflowStatementHistory.CashflowStatements = append(summary.CashflowStatementHistory.CashflowStatements, struct {
						OperatingCashflow  float64 `json:"operatingCashflow"`
						CapitalExpenditures float64 `json:"capitalExpenditures"`
					}{OperatingCashflow: opCash, CapitalExpenditures: capEx})
				}
			}
		}
	}

	// Parse incomeStatementHistory
	if incHist, ok := resMap["incomeStatementHistory"].(map[string]interface{}); ok {
		if incStmts, ok := incHist["incomeStatementHistory"].([]interface{}); ok {
			for _, s := range incStmts {
				if sMap, ok := s.(map[string]interface{}); ok {
					netInc := extractRawValueDirect(sMap, "netIncome")
					opInc := extractRawValueDirect(sMap, "operatingIncome")
					summary.IncomeStatementHistory.IncomeStatementHistory = append(summary.IncomeStatementHistory.IncomeStatementHistory, struct {
						NetIncome       float64 `json:"netIncome"`
						OperatingIncome float64 `json:"operatingIncome"`
					}{NetIncome: netInc, OperatingIncome: opInc})
				}
			}
		}
	}

	// Parse balanceSheetHistory
	if bsHist, ok := resMap["balanceSheetHistory"].(map[string]interface{}); ok {
		if bsStmts, ok := bsHist["balanceSheetStatements"].([]interface{}); ok {
			for _, s := range bsStmts {
				if sMap, ok := s.(map[string]interface{}); ok {
					totAss := extractRawValueDirect(sMap, "totalAssets")
					totCurrLiab := extractRawValueDirect(sMap, "totalCurrentLiabilities")
					cVal := extractRawValueDirect(sMap, "cash")
					summary.BalanceSheetHistory.BalanceSheetStatements = append(summary.BalanceSheetHistory.BalanceSheetStatements, struct {
						TotalAssets            float64 `json:"totalAssets"`
						TotalCurrentLiabilities float64 `json:"totalCurrentLiabilities"`
						Cash                   float64 `json:"cash"`
					}{TotalAssets: totAss, TotalCurrentLiabilities: totCurrLiab, Cash: cVal})
				}
			}
		}
	}

	setToCache(cacheKey, &summary, ttlQuoteSummary)
	return &summary, nil
}

func extractRawValue(root map[string]interface{}, module, key string) float64 {
	mod, ok := root[module].(map[string]interface{})
	if !ok {
		return 0
	}
	return extractRawValueDirect(mod, key)
}

func extractRawValueDirect(m map[string]interface{}, key string) float64 {
	val, ok := m[key].(map[string]interface{})
	if !ok {
		// Try raw number if it exists
		if num, ok := m[key].(float64); ok {
			return num
		}
		return 0
	}
	raw, ok := val["raw"]
	if !ok {
		return 0
	}
	return parseFloat(raw)
}

type YahooNewsItem struct {
	Title     string `json:"title"`
	Publisher string `json:"publisher"`
	URL       string `json:"url"`
}

// SearchNews searches for news related to the ticker symbol
func SearchNews(symbol string) ([]YahooNewsItem, error) {
	cacheKey := "search:" + symbol
	if val, ok := getFromCache(cacheKey); ok {
		return val.([]YahooNewsItem), nil
	}

	urlStr := fmt.Sprintf("https://query2.finance.yahoo.com/v1/finance/search?q=%s", url.QueryEscape(symbol))
	resp, err := client.Get(urlStr)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("yahoo search API returned status %d", resp.StatusCode)
	}

	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}

	var result struct {
		News []struct {
			Title     string `json:"title"`
			Publisher string `json:"publisher"`
			Link      string `json:"link"`
		} `json:"news"`
	}

	if err := json.Unmarshal(body, &result); err != nil {
		return nil, err
	}

	var items []YahooNewsItem
	for _, n := range result.News {
		items = append(items, YahooNewsItem{
			Title:     n.Title,
			Publisher: n.Publisher,
			URL:       n.Link,
		})
	}

	setToCache(cacheKey, items, ttlSearch)
	return items, nil
}
