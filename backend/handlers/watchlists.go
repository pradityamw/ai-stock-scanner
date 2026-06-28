package handlers

import (
	"stock-scanner/database"
	"time"

	"github.com/gofiber/fiber/v2"
)

// ── DB Models ─────────────────────────────────────────────────────────────────

type Watchlist struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
}

func (Watchlist) TableName() string { return "watchlists" }

type WatchlistItem struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	WatchlistID uint      `json:"watchlist_id"`
	Ticker      string    `json:"ticker"`
	CreatedAt   time.Time `json:"created_at"`
}

func (WatchlistItem) TableName() string { return "watchlist_items" }

// ──────────────────────────────────────────────────────────────────────────────

// GET /api/watchlists
func GetWatchlists(c *fiber.Ctx) error {
	var watchlists []Watchlist
	if err := database.DB.Order("created_at DESC").Find(&watchlists).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	type WatchlistStock struct {
		Ticker           string   `json:"ticker"`
		Name             string   `json:"name"`
		Sector           string   `json:"sector"`
		OpportunityScore *float64 `json:"opportunity_score"`
		Classification   *string  `json:"classification"`
	}

	type WatchlistWithStocks struct {
		ID          uint             `json:"id"`
		Name        string           `json:"name"`
		Description string           `json:"description"`
		CreatedAt   time.Time        `json:"created_at"`
		Stocks      []WatchlistStock `json:"stocks"`
	}

	results := make([]WatchlistWithStocks, 0, len(watchlists))

	for _, wl := range watchlists {
		var items []WatchlistItem
		database.DB.Where("watchlist_id = ?", wl.ID).Find(&items)

		stocks := make([]WatchlistStock, 0, len(items))
		for _, item := range items {
			ticker := item.Ticker

			// Fetch stock metadata
			var stockRow StockModel
			database.DB.Where("ticker = ?", ticker).First(&stockRow)

			// Fetch latest score
			type ScoreRow struct {
				OpportunityScore *float64
				Classification   *string
			}
			var score ScoreRow
			database.DB.
				Table("stock_scores ss").
				Select("ss.opportunity_score, ss.classification").
				Joins("JOIN stocks s ON s.id = ss.stock_id").
				Where("s.ticker = ?", ticker).
				Order("ss.date DESC").
				Limit(1).
				Scan(&score)

			stocks = append(stocks, WatchlistStock{
				Ticker:           ticker,
				Name:             stockRow.Name,
				Sector:           stockRow.Sector,
				OpportunityScore: score.OpportunityScore,
				Classification:   score.Classification,
			})
		}

		results = append(results, WatchlistWithStocks{
			ID:          wl.ID,
			Name:        wl.Name,
			Description: wl.Description,
			CreatedAt:   wl.CreatedAt,
			Stocks:      stocks,
		})
	}

	return c.JSON(results)
}

// POST /api/watchlists
func CreateWatchlist(c *fiber.Ctx) error {
	var body struct {
		Name        string `json:"name"`
		Description string `json:"description"`
	}
	if err := c.BodyParser(&body); err != nil || body.Name == "" {
		return c.Status(400).JSON(fiber.Map{"error": "name is required"})
	}

	wl := Watchlist{Name: body.Name, Description: body.Description}
	if err := database.DB.Create(&wl).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(201).JSON(wl)
}

// DELETE /api/watchlists/:id
func DeleteWatchlist(c *fiber.Ctx) error {
	id := c.Params("id")
	if err := database.DB.Delete(&Watchlist{}, id).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	// Also delete associated items
	database.DB.Where("watchlist_id = ?", id).Delete(&WatchlistItem{})
	return c.JSON(fiber.Map{"success": true})
}

// POST /api/watchlists/:id/items
func AddWatchlistItem(c *fiber.Ctx) error {
	watchlistIDStr := c.Params("id")
	var body struct {
		Ticker string `json:"ticker"`
	}
	if err := c.BodyParser(&body); err != nil || body.Ticker == "" {
		return c.Status(400).JSON(fiber.Map{"error": "ticker is required"})
	}

	watchlistID, err := parseUint(watchlistIDStr)
	if err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "invalid watchlist id"})
	}

	// Check if already exists
	var existing WatchlistItem
	database.DB.Where("watchlist_id = ? AND ticker = ?", watchlistID, body.Ticker).First(&existing)
	if existing.ID != 0 {
		return c.Status(409).JSON(fiber.Map{"error": "ticker already in watchlist"})
	}

	item := WatchlistItem{WatchlistID: watchlistID, Ticker: body.Ticker}
	if err := database.DB.Create(&item).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}

	return c.Status(201).JSON(item)
}

// DELETE /api/watchlists/:id/items/:ticker
func RemoveWatchlistItem(c *fiber.Ctx) error {
	watchlistID := c.Params("id")
	ticker := c.Params("ticker")
	if err := database.DB.
		Where("watchlist_id = ? AND ticker = ?", watchlistID, ticker).
		Delete(&WatchlistItem{}).Error; err != nil {
		return c.Status(500).JSON(fiber.Map{"error": err.Error()})
	}
	return c.JSON(fiber.Map{"success": true})
}

func parseUint(s string) (uint, error) {
	var n uint
	for _, ch := range s {
		if ch < '0' || ch > '9' {
			return 0, fiber.NewError(400, "invalid id")
		}
		n = n*10 + uint(ch-'0')
	}
	return n, nil
}
