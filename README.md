# 🇮🇩 AI Stock Hunter Indonesia Pro

> **Sistem Pemindaian Saham & AI Multi-Agent Research untuk Bursa Efek Indonesia (BEI) berbasis Next.js & Supabase**

Sistem ini memindai seluruh saham yang terdaftar di BEI secara otomatis, menganalisis saham menggunakan pipeline kecerdasan buatan multi-agent (Teknikal, Aliran Dana, Fundamental, Berita/Katalis), menghitung skor peluang komposit, dan mengirimkan ringkasan analisa serta rekomendasi harian langsung ke Telegram Anda.

Aplikasi ini telah dimigrasikan menjadi aplikasi full-stack **Next.js** (App Router) terintegrasi dengan **Supabase** (PostgreSQL) agar mudah dijalankan secara lokal tanpa Docker dan siap dideploy ke **Vercel** hanya dalam beberapa klik!

---

## ✨ Fitur Utama

- 🤖 **Pipeline AI Multi-Agent**: Agen spesialis untuk analisis teknikal, fundamental, news sentiment, money flow, dan komite investasi.
- 📊 **Skor Komposit Peluang**: Formula skor dinamis (0–100) berbasis bobot kustom yang menggabungkan berbagai dimensi analisis.
- 📈 **Analisis Teknikal Otomatis**: Menghitung RSI, MACD, Bollinger Bands, Moving Average, Volume Breakout, dll.
- 💰 **Analisis Fundamental & Valuasi**: Menghitung pertumbuhan laba/pendapatan, rasio utang (DER), ROE, PER, dan PBV.
- 📰 **Sentiment AI (Gemini)**: Menganalisis berita dan sentimen publik terkini menggunakan Google Gemini API.
- 📱 **Notifikasi Telegram**: Ringkasan pra-pembukaan (pre-market) dan penutupan (post-market) otomatis ke Telegram Channel atau Grup.
- 🗂️ **Database Supabase**: Menyimpan data histori pemindaian untuk pelacakan performa.
- ☁️ **Vercel Ready**: Bisa di-deploy ke Vercel secara langsung dengan dukungan Vercel Cron Jobs untuk jadwal otomatis.

---

## 🏗️ Arsitektur Sistem

```
┌────────────────────────────────────────────────────────┐
│               Next.js App Router (Vercel)              │
│                                                        │
│   ┌──────────────────────┐    ┌─────────────────────┐  │
│   │     Frontend UI      │◄──►│    API Route Handlers│  │
│   │    (React/Tailwind)  │    │     (Serverless)    │  │
│   └──────────────────────┘    └──────────┬──────────┘  │
│                                          │             │
│                                          ▼             │
│                               ┌─────────────────────┐  │
│                               │   AI Agent Pipeline │  │
│                               │   • Technical Agent │  │
│                               │   • Flow Agent      │  │
│                               │   • Fundamental Agt │  │
│                               │   • News Agent      │  │
│                               │   • Committee Agent │  │
│                               └──────────┬──────────┘  │
└──────────────────────────────────────────┼─────────────┘
                                           │
         ┌─────────────────────────────────┴───┐
         ▼                                     ▼
┌──────────────────┐                 ┌──────────────────┐
│  Supabase DB     │                 │   Telegram Bot   │
│  (PostgreSQL)    │                 │   Alerts         │
└──────────────────┘                 └──────────────────┘
```

---

## 🚀 Panduan Persiapan Lokal

### Prasyarat
- [Node.js](https://nodejs.org/) (versi 18+)
- Akun [Supabase](https://supabase.com) (gratis)
- Google Gemini API Key (untuk analisa AI)
- Token Bot Telegram & Chat ID (Opsional — untuk notifikasi)

### 1. Kloning Repository & Install Dependensi
```bash
git clone https://github.com/username/ai-stock-scanner.git
cd ai-stock-scanner
npm install
```

### 2. Setup Database di Supabase
1. Buat project baru di [Supabase Dashboard](https://supabase.com/dashboard).
2. Pergi ke menu **SQL Editor**.
3. Buka file `supabase-schema.sql` dari project ini, salin seluruh isinya, tempel ke SQL Editor Supabase, lalu jalankan (**Run**).
4. Tabel-tabel database dan kebijakan keamanan RLS akan dibuat secara otomatis.

### 3. Konfigurasi Environment Variables
Salin file `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```

Buka `.env.local` dan isi kredensial Anda:
```env
# Supabase Credentials (bisa dilihat di Project Settings -> API)
NEXT_PUBLIC_SUPABASE_URL=https://project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Gemini AI (https://aistudio.google.com/apikey)
GEMINI_API_KEY=your-gemini-key

# Telegram Bot (Opsional)
TELEGRAM_BOT_TOKEN=your-bot-token
TELEGRAM_CHAT_ID=your-chat-or-channel-id

# App URL (Gunakan http://localhost:3000 untuk lokal)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 💻 Cara Menjalankan

### Menjalankan Mode Development
```bash
npm run dev
```
Buka [http://localhost:3000](http://localhost:3000) di browser Anda.

### Membangun Aplikasi untuk Produksi
```bash
npm run build
npm start
```

---

## ☁️ Panduan Deploy ke Vercel

Aplikasi ini dapat dideploy secara instan ke Vercel.

1. Hubungkan repository GitHub Anda ke [Vercel](https://vercel.com).
2. Tambahkan variabel lingkungan (Environment Variables) berikut pada pengaturan proyek Vercel:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
   - `NEXT_PUBLIC_APP_URL` (isi dengan URL deployment Vercel Anda, misal: `https://ai-stock-scanner.vercel.app`)
3. Klik **Deploy**.

### Menjadwalkan Otomatis (Cron Jobs Vercel)
Untuk menjalankan pemindaian saham dan mengirimkan laporan secara otomatis setiap hari kerja, buat file `vercel.json` di root directory dengan konfigurasi berikut:

```json
{
  "crons": [
    {
      "path": "/api/scanner/run",
      "schedule": "0 1 * * 1-5"
    },
    {
      "path": "/api/reports/generate?report_type=PRE_MARKET",
      "schedule": "30 1 * * 1-5"
    }
  ]
}
```
*Catatan: Schedule di atas berjalan pada pukul 08:00 WIB (01:00 UTC) dan 08:30 WIB (01:30 UTC) setiap hari Senin hingga Jumat (hari bursa).*

---

## 🤖 Detail API Endpoints

| Method | Endpoint | Keterangan |
|---|---|---|
| `POST` | `/api/scanner/run` | Menjalankan pipeline pemindaian dan analisa seluruh saham BEI |
| `GET` | `/api/scanner/status` | Mengambil status progress dari pemindaian yang sedang berjalan |
| `GET` | `/api/scanner/results` | Mengambil hasil pemindaian terbaru |
| `POST` | `/api/reports/generate` | Membuat ringkasan laporan harian & mengirimkannya ke Telegram |
| `GET` | `/api/reports/latest` | Mengambil laporan terbaru untuk dashboard |
| `GET` | `/api/stocks/[ticker]` | Detail profil saham, riwayat harga, skor analisis AI, bull & bear case |

---

## 📐 Formula Penilaian (Scoring)

Skor Peluang Saham (Opportunity Score) dihitung berdasarkan bobot persentase berikut (dapat diubah di halaman Settings):
1. **Flow Analyst (Volume / Foreign Flow)**: Default **35%**
2. **Technical Analyst (Indicator Breakouts)**: Default **25%**
3. **News Sentiment (Gemini AI)**: Default **20%**
4. **Fundamental Health (ROE/Growth/Debt)**: Default **10%**
5. **Market Regime Score**: Default **10%**

---

## ⚠️ Disclaimer

> Perangkat lunak ini dikembangkan hanya untuk tujuan edukasi dan penyediaan informasi. Hasil analisis kecerdasan buatan bukan merupakan rekomendasi ajakan beli atau jual saham. Selalu lakukan riset pribadi (DYOR) sebelum mengambil keputusan investasi.

---

<div align="center">
  Dibuat dengan ❤️ untuk komunitas investor Indonesia 🇮🇩
</div>
