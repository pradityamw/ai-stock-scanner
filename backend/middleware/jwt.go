package middleware

import (
	"fmt"
	"strings"
	"time"

	"stock-scanner/config"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

// AuthRequired protects routes and requires a valid JWT cookie or a Cron API Key
func AuthRequired() fiber.Handler {
	return func(c *fiber.Ctx) error {
		// 1. Check Cron Secret in headers (bypass for cron jobs)
		apiKey := c.Get("x-api-key")
		if apiKey == "" {
			authHeader := c.Get("Authorization")
			if strings.HasPrefix(authHeader, "Bearer ") {
				apiKey = strings.TrimPrefix(authHeader, "Bearer ")
			}
		}

		if apiKey != "" && apiKey == config.AppConfig.CronSecret {
			return c.Next()
		}

		// 2. Check session cookie
		sessionToken := c.Cookies("session")
		if sessionToken == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   "Unauthorized. Sesi berakhir atau token tidak ditemukan.",
			})
		}

		// Parse and validate token
		token, err := jwt.Parse(sessionToken, func(token *jwt.Token) (interface{}, error) {
			// Don't forget to validate the alg is HMAC
			if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
			}
			return []byte(config.AppConfig.AuthSecret), nil
		})

		if err != nil || !token.Valid {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   "Unauthorized. Sesi tidak valid atau terganggu.",
			})
		}

		claims, ok := token.Claims.(jwt.MapClaims)
		if !ok {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"success": false,
				"error":   "Unauthorized. Claims tidak valid.",
			})
		}

		// Check expiration. In the TS code, exp is milliseconds
		if expVal, exists := claims["exp"]; exists {
			var expMs int64
			switch v := expVal.(type) {
			case float64:
				expMs = int64(v)
			case int64:
				expMs = v
			}

			// Convert ms to time
			expTime := time.Unix(expMs/1000, (expMs%1000)*1000000)
			if time.Now().After(expTime) {
				return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
					"success": false,
					"error":   "Unauthorized. Sesi telah kedaluwarsa.",
				})
			}
		}

		// Store email in locals for downstream use if needed
		if emailVal, exists := claims["email"]; exists {
			c.Locals("user_email", emailVal)
		}

		return c.Next()
	}
}
