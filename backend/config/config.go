package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	DatabaseURL      string
	GeminiAPIKey     string
	GeminiAPIKey1    string
	GeminiAPIKey2    string
	GeminiAPIKey3    string
	GeminiAPIKey4    string
	GeminiAPIKey5    string
	GeminiAPIKey6    string
	GeminiAPIKey7    string
	GeminiAPIKey8    string
	GeminiAPIKey9    string
	GeminiAPIKey10   string
	OpenAIAPIKey     string
	TelegramBotToken string
	TelegramChatID   string
	AuthSecret       string
	CronSecret       string
	OwnerEmail       string
	OwnerPassword    string
	CorsOrigins      string
	ScanSchedule     string
}

var AppConfig *Config

func LoadConfig(envPath string) {
	if envPath != "" {
		if err := godotenv.Load(envPath); err != nil {
			log.Println("Warning: No .env file found at specified path, reading from environment variables")
		}
	} else {
		// Try loading from parent dir (project root) or current dir
		_ = godotenv.Load("../.env.local")
		_ = godotenv.Load("../.env")
		_ = godotenv.Load(".env.local")
		_ = godotenv.Load(".env")
	}

	AppConfig = &Config{
		DatabaseURL:      getEnv("DATABASE_URL", ""),
		GeminiAPIKey:     getEnv("GEMINI_API_KEY", ""),
		GeminiAPIKey1:    getEnv("GEMINI_API_KEY_1", ""),
		GeminiAPIKey2:    getEnv("GEMINI_API_KEY_2", ""),
		GeminiAPIKey3:    getEnv("GEMINI_API_KEY_3", ""),
		GeminiAPIKey4:    getEnv("GEMINI_API_KEY_4", ""),
		GeminiAPIKey5:    getEnv("GEMINI_API_KEY_5", ""),
		GeminiAPIKey6:    getEnv("GEMINI_API_KEY_6", ""),
		GeminiAPIKey7:    getEnv("GEMINI_API_KEY_7", ""),
		GeminiAPIKey8:    getEnv("GEMINI_API_KEY_8", ""),
		GeminiAPIKey9:    getEnv("GEMINI_API_KEY_9", ""),
		GeminiAPIKey10:   getEnv("GEMINI_API_KEY_10", ""),
		OpenAIAPIKey:     getEnv("OPENAI_API_KEY", ""),
		TelegramBotToken: getEnv("TELEGRAM_BOT_TOKEN", ""),
		TelegramChatID:   getEnv("TELEGRAM_CHAT_ID", ""),
		AuthSecret:       getEnv("AUTH_SECRET", "ai-stock-hunter-indonesia-super-secret-key-2026-xyz"),
		CronSecret:       getEnv("CRON_SECRET", "cron-secret-api-key-bypass-12345"),
		OwnerEmail:       getEnv("OWNER_EMAIL", "ownertrade@trade.com"),
		OwnerPassword:    getEnv("OWNER_PASSWORD", "OwnerTrade123"),
		CorsOrigins:      getEnv("CORS_ORIGINS", "http://localhost:3000"),
		ScanSchedule:     getEnv("SCAN_SCHEDULE", "0 6 * * 1-5"),
	}

	log.Printf("[Config] Loaded. Owner: %s | DB: %s...", AppConfig.OwnerEmail, safePrefix(AppConfig.DatabaseURL, 30))
}

// GeminiKeys returns all non-empty Gemini API keys for rotation
func (c *Config) GeminiKeys() []string {
	candidates := []string{
		c.GeminiAPIKey,
		c.GeminiAPIKey1,
		c.GeminiAPIKey2,
		c.GeminiAPIKey3,
		c.GeminiAPIKey4,
		c.GeminiAPIKey5,
		c.GeminiAPIKey6,
		c.GeminiAPIKey7,
		c.GeminiAPIKey8,
		c.GeminiAPIKey9,
		c.GeminiAPIKey10,
	}
	var keys []string
	for _, k := range candidates {
		if k != "" {
			keys = append(keys, k)
		}
	}
	return keys
}

func getEnv(key, defaultVal string) string {
	if val, ok := os.LookupEnv(key); ok && val != "" {
		return val
	}
	return defaultVal
}

func safePrefix(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n]
}
