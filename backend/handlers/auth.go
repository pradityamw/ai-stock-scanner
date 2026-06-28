package handlers

import (
	"time"

	"stock-scanner/config"

	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
)

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// POST /api/auth/login
func Login(c *fiber.Ctx) error {
	var req loginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Format request tidak valid.",
		})
	}

	if req.Email == "" || req.Password == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"success": false,
			"error":   "Email dan password harus diisi.",
		})
	}

	cfg := config.AppConfig

	// Case-insensitive email check, case-sensitive password
	emailMatch := false
	if len(req.Email) == len(cfg.OwnerEmail) {
		emailMatch = true
		for i := 0; i < len(req.Email); i++ {
			e := req.Email[i]
			o := cfg.OwnerEmail[i]
			if e >= 'A' && e <= 'Z' {
				e += 32
			}
			if o >= 'A' && o <= 'Z' {
				o += 32
			}
			if e != o {
				emailMatch = false
				break
			}
		}
	}

	if !emailMatch || req.Password != cfg.OwnerPassword {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"success": false,
			"error":   "Email atau password salah.",
		})
	}

	// Create JWT token (exp in milliseconds, matching Next.js format)
	expiresAt := time.Now().Add(24 * time.Hour).UnixMilli()
	claims := jwt.MapClaims{
		"email": cfg.OwnerEmail,
		"exp":   expiresAt,
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	tokenStr, err := token.SignedString([]byte(cfg.AuthSecret))
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"success": false,
			"error":   "Gagal membuat session token.",
		})
	}

	// Set HTTP-only cookie
	c.Cookie(&fiber.Cookie{
		Name:     "session",
		Value:    tokenStr,
		Path:     "/",
		MaxAge:   24 * 60 * 60, // 24 hours in seconds
		HTTPOnly: true,
		SameSite: "Lax",
		Secure:   false, // set to true in production
	})

	return c.JSON(fiber.Map{
		"success": true,
		"message": "Login berhasil!",
	})
}

// POST /api/auth/logout
func Logout(c *fiber.Ctx) error {
	c.Cookie(&fiber.Cookie{
		Name:     "session",
		Value:    "",
		Path:     "/",
		MaxAge:   -1,
		HTTPOnly: true,
	})
	return c.JSON(fiber.Map{
		"success": true,
		"message": "Logout berhasil.",
	})
}

// GET /api/auth/me
func Me(c *fiber.Ctx) error {
	email := c.Locals("user_email")
	return c.JSON(fiber.Map{
		"success": true,
		"email":   email,
	})
}
