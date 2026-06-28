package database

import (
	"log"
	"stock-scanner/config"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

type Stock struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Ticker    string    `gorm:"uniqueIndex" json:"ticker"`
	Name      string    `json:"name"`
	Sector    string    `json:"sector"`
	Industry  string    `json:"industry"`
	MarketCap int64     `json:"market_cap"`
	CreatedAt time.Time `json:"created_at"`
}

func (Stock) TableName() string { return "stocks" }

type StockPrice struct {
	ID      uint      `gorm:"primaryKey" json:"id"`
	StockID uint      `gorm:"uniqueIndex:idx_stock_prices_stock_id_date" json:"stock_id"`
	Date    string    `gorm:"type:date;uniqueIndex:idx_stock_prices_stock_id_date" json:"date"`
	Open    float64   `json:"open"`
	High    float64   `json:"high"`
	Low     float64   `json:"low"`
	Close   float64   `json:"close"`
	Volume  int64     `json:"volume"`
}

func (StockPrice) TableName() string { return "stock_prices" }

type StockScore struct {
	ID               uint      `gorm:"primaryKey" json:"id"`
	StockID          uint      `gorm:"uniqueIndex:idx_stock_scores_stock_id_date" json:"stock_id"`
	Date             string    `gorm:"type:date;uniqueIndex:idx_stock_scores_stock_id_date" json:"date"`
	OpportunityScore float64   `json:"opportunity_score"`
	ConfidenceScore  float64   `json:"confidence_score"`
	TechnicalScore   float64   `json:"technical_score"`
	FlowScore        float64   `json:"flow_score"`
	NewsScore        float64   `json:"news_score"`
	FundamentalScore float64   `json:"fundamental_score"`
	RiskScore        float64   `json:"risk_score"`
	Classification   string    `json:"classification"`
	AISummary        string    `json:"ai_summary"`
	BullCase         string    `json:"bull_case"`
	BearCase         string    `json:"bear_case"`
	TechnicalData    string    `gorm:"type:jsonb" json:"technical_data"`
	FundamentalData  string    `gorm:"type:jsonb" json:"fundamental_data"`
	FlowData         string    `gorm:"type:jsonb" json:"flow_data"`
	RiskData         string    `gorm:"type:jsonb" json:"risk_data"`
	NewsData         string    `gorm:"type:jsonb" json:"news_data"`
	CreatedAt        time.Time `json:"created_at"`
}

func (StockScore) TableName() string { return "stock_scores" }

type ScanStatus struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	IsRunning bool      `json:"is_running"`
	Progress  int       `json:"progress"`
	Message   string    `json:"message"`
	LastRun   time.Time `json:"last_run"`
	UpdatedAt time.Time `json:"updated_at"`
}

func (ScanStatus) TableName() string { return "scan_status" }

func InitDB() {
	var err error
	dsn := config.AppConfig.DatabaseURL

	// Configure GORM logger
	gormConfig := &gorm.Config{
		Logger: logger.Default.LogMode(logger.Info),
	}

	DB, err = gorm.Open(postgres.Open(dsn), gormConfig)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	log.Println("Database connection established successfully")
}
