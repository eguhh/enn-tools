# ENN Tools

**ENN Tools** adalah aplikasi web & PWA (*Progressive Web App*) untuk mengunduh media dari berbagai platform secara cepat, bersih, dan privat.

## Fitur Utama

- **Web App & Installable PWA:** Bisa langsung dipasang di Android, iOS, maupun Desktop dari browser.
- **Modular Extractor Backend:** Mendukung TikTok (no watermark & photo slides), Reddit (video & gallery), Pinterest (video HD & original image), serta fallback OpenGraph & **`yt-dlp`** lokal (untuk YouTube, Instagram, X/Twitter, Facebook, Threads, dll.).
- **Stream Proxy Terintegrasi:** Mengatasi limitasi CORS browser dan mengatur nama file otomatis saat diunduh.
- **Mode Batch:** Analisis banyak tautan sekaligus dalam satu waktu.
- **Riwayat Lokal & Tema:** Riwayat unduhan disimpan di `localStorage` browser dengan pilihan tema Dark / Light.

## Cara Menjalankan

```bash
# 1. Install dependencies
npm install

# 2. Jalankan mode development (Frontend Vite + Backend Express)
npm run dev
```

Akses di browser: `http://localhost:5173`

## Build Production

```bash
npm run build
npm start
```

> **Tips:** Install [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) di sistem kamu agar ENN Tools otomatis mendukung YouTube, Instagram, X/Twitter, dan 1000+ situs lainnya secara lokal.
