package main

import (
	"log"
	"os"
	"strings"

	"stock-scanner/config"
	"stock-scanner/database"
	"stock-scanner/handlers"
	"stock-scanner/middleware"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
)

func main() {
	// ── 1. Load configuration ───────────────────────────────────────────────
	config.LoadConfig("")

	// ── 2. Connect to database ──────────────────────────────────────────────
	database.InitDB()

	// ── 3. Create Fiber app ─────────────────────────────────────────────────
	app := fiber.New(fiber.Config{
		AppName:      "AI Stock Scanner Go Backend v1.0",
		ReadTimeout:  0, // No timeout for long-running scans
		WriteTimeout: 0,
		BodyLimit:    4 * 1024 * 1024, // 4MB
		ErrorHandler: func(c *fiber.Ctx, err error) error {
			code := fiber.StatusInternalServerError
			if e, ok := err.(*fiber.Error); ok {
				code = e.Code
			}
			return c.Status(code).JSON(fiber.Map{
				"success": false,
				"error":   err.Error(),
			})
		},
	})

	// ── 4. Global Middleware ────────────────────────────────────────────────

	// Recovery from panics
	app.Use(recover.New(recover.Config{
		EnableStackTrace: true,
	}))

	// Request logger
	app.Use(logger.New(logger.Config{
		Format: "[${time}] ${status} ${method} ${path} - ${latency}\n",
	}))

	// CORS — allow Next.js frontend
	origins := config.AppConfig.CorsOrigins
	if origins == "" {
		origins = "http://localhost:3000"
	}
	app.Use(cors.New(cors.Config{
		AllowOrigins:     origins,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization, x-api-key",
		AllowMethods:     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
		AllowCredentials: true,
	}))

	// ── 5. Health check ─────────────────────────────────────────────────────
	app.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"service": "AI Stock Scanner Go Backend",
		})
	})

	// ── 6. API Routes ────────────────────────────────────────────────────────
	api := app.Group("/api")

	// ── Auth (public) ───────────────────────────────────────────────────────
	auth := api.Group("/auth")
	auth.Post("/login", handlers.Login)
	auth.Post("/logout", handlers.Logout)
	auth.Get("/me", middleware.AuthRequired(), handlers.Me)

	// ── Protected routes (JWT required) ─────────────────────────────────────
	protected := api.Group("/", middleware.AuthRequired())

	// Stocks
	stocks := protected.Group("/stocks")
	stocks.Get("/", handlers.GetStocks)
	stocks.Get("/top", handlers.GetTopStocks)
	stocks.Get("/:ticker", handlers.GetStock)
	stocks.Get("/:ticker/history", handlers.GetStockHistory)
	stocks.Get("/:ticker/scores", handlers.GetStockScores)

	// Market
	market := protected.Group("/market")
	market.Get("/regime", handlers.GetMarketRegime)
	market.Get("/sectors", handlers.GetSectorPerformance)
	market.Get("/breadth", handlers.GetMarketBreadth)
	market.Get("/foreign-flow", handlers.GetForeignFlow)

	// Watchlists
	watchlists := protected.Group("/watchlists")
	watchlists.Get("/", handlers.GetWatchlists)
	watchlists.Post("/", handlers.CreateWatchlist)
	watchlists.Delete("/:id", handlers.DeleteWatchlist)
	watchlists.Post("/:id/items", handlers.AddWatchlistItem)
	watchlists.Delete("/:id/items/:ticker", handlers.RemoveWatchlistItem)

	// Scanner
	scannerGroup := protected.Group("/scanner")
	scannerGroup.Get("/run", handlers.RunScanner)
	scannerGroup.Post("/run", handlers.RunScanner)
	scannerGroup.Get("/status", handlers.GetLatestScanStatus)
	scannerGroup.Get("/status/:id", handlers.GetScanStatus)
	scannerGroup.Get("/results", handlers.GetLatestScanResults)

	// Reports
	reports := protected.Group("/reports")
	reports.Get("/", handlers.GetReports)
	reports.Get("/latest", handlers.GetLatestReport)
	reports.Get("/:id", handlers.GetReport)

	// Analytics
	analytics := protected.Group("/analytics")
	analytics.Get("/performance", handlers.GetPerformance)

	// ── 7. 404 handler ───────────────────────────────────────────────────────
	app.Use(func(c *fiber.Ctx) error {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"success": false,
			"error":   "Route not found: " + c.Method() + " " + c.Path(),
		})
	})

	// ── 8. Start server ──────────────────────────────────────────────────────
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	if !strings.HasPrefix(port, ":") {
		port = ":" + port
	}

	log.Printf("🚀 AI Stock Scanner Go Backend listening on http://localhost%s", port)
	log.Printf("   CORS origins: %s", origins)

	if err := app.Listen(port); err != nil {
		log.Fatalf("Server failed to start: %v", err)
	}
}
