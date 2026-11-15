# VR-game-project

Koleksi dua game 3D & WebXR (**LabirinMimir** dan **2026 Barista Simulator**) yang disatukan dengan **Nintendo Switch-Style Game Selector UI** di root repository.

---

## Nintendo-Style Game Selector (`index.html`)

Halaman utama (`index.html`, `hub/style.css`, `hub/app.js`) berfungsi sebagai launcher interaktif bergaya **Nintendo Switch Home Menu**:

- **Carousel Pilihan Game** dengan border glow cyan berdenyut pada tile aktif.
- **Navigasi Multi-Input**: Keyboard (`←`/`→` atau `A`/`D`, `Enter`/`Space` untuk mulai, `X` untuk galeri/detail, `Y` untuk tema, `M` untuk suara), mouse/touch, dan **Gamepad API** (D-pad / Analog + tombol A/B/X/Y).
- **System Dock**:
  - **Album**: Galeri screenshot in-game dari kedua game.
  - **Kontrol**: Panduan kontrol Desktop, Mobile/Stereo, dan WebXR Headset.
  - **Suara**: Efek audio UI berbasis Web Audio API (dapat di-mute).
  - **Tema**: Toggle antara tema **Basic Black** dan **Basic White**.
- **Deteksi WebXR & Baterai Otomatis**: Menampilkan status `WebXR Ready` atau `Desktop / Stereo` di status bar kanan atas.

---

## Daftar Game

### 1. LabirinMimir (`./LabirinMimir/`)
Game survival horor labirin 3D & WebXR berbasis **Center-Cursor Gaze** (sebelumnya *Backrooms Chimera VR*).

- **Tujuan**: Kumpulkan **3 Fuse** yang tersebar di dalam labirin untuk membuka **Exit Gate** sambil menghindar atau melumpuhkan entitas **Chimera**.
- **Navigasi Hybrid Gaze**:
  - Tatap cincin **JALAN / STOP** di bawah kaki untuk berjalan bebas mengikuti arah pandangan.
  - Tatap **Waypoint Hijau** atau lantai untuk meluncur ke titik tujuan.
  - Mendukung kontrol keyboard (`WASD` / panah) & gamepad sebagai fallback.
- **Mystery Drop Acak**:
  - **AK-47**: Menembak otomatis saat Center Cursor diarahkan ke Chimera.
  - **Panci**: Serangan jarak dekat *BONK* yang memukul mundur dan men-stun Chimera.
  - **Lentera Biru**: Dapat dilempar untuk men-stun Chimera dan memancarkan aura aman sementara.
- **Mode Tampilan & Audio**: Mendukung **WebXR Immersive VR**, **Stereo Split-Screen** (VR Box / Cardboard), dan **Fullscreen Mono**, dilengkapi filter VHS serta audio 3-channel prioritas (`scare > chase > bgm`).

> Detail arsitektur dan istilah lengkap tersedia di [`LabirinMimir/GLOSSARY.md`](./LabirinMimir/GLOSSARY.md) dan [`LabirinMimir/docs/adr/`](./LabirinMimir/docs/adr/).

---

### 2. 2026 Barista Simulator (`./espresso/`)
Simulator barista 3D & WebXR first-person dengan **Single Center Reticle** untuk desktop, mobile, dan headset VR.

- **Mode Permainan**:
  - **Showcase Career** (5 pesanan signature 2026):
    1. *-86°C Dirty Espresso*
    2. *Sea-Salt Cold Foam Americano*
    3. *3D Foam Sculpture Cappuccino* (dengan freehand foam etching 512×512)
    4. *Dubai Pistachio Latte*
    5. *Jiggly Pudding Mocha*
  - **Free-Play Sandbox** (akses bebas semua bahan + 3 resep bonus):
    - *Espresso Tonic Citrus*, *Tiramisu Mascarpone Latte*, dan *Royal Purple Ube Latte*.
- **Sistem Interaksi & Grafis**:
  - **Smart Tool Swap**: Alat yang tidak dipakai otomatis kembali ke Home Socket, sedangkan portafilter dan gelas ditempatkan eksplisit di Work Socket.
  - **Adaptive Material Quality**: `MeshPhysicalMaterial` transmission penuh di desktop dan shader Fresnel/specular ringan di WebXR.
  - **ASMR Audio Prosedural**: Umpan balik suara penggilingan, ekstraksi 9-bar, steam microfoam, dan bell serving.

> Detail arsitektur dan istilah lengkap tersedia di [`espresso/GLOSSARY.md`](./espresso/GLOSSARY.md) dan [`espresso/docs/adr/`](./espresso/docs/adr/).

---

## Struktur Repository

```text
VR-game-project/
├── index.html               # Nintendo Switch-style Game Selector UI
├── hub/
│   ├── style.css            # Tema Basic Black & Basic White, Joy-Con rail, animasi carousel
│   └── app.js               # State carousel, Web Audio SFX, Gamepad API, modal galeri & kontrol
├── LabirinMimir/            # Game Labirin 3D & WebXR (HTML/CSS/Three.js r128)
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   ├── docs/adr/
│   ├── docs_capture/        # Screenshot gameplay
│   └── *.mp3                # Aset audio lokal
├── espresso/                # Game Barista 3D & WebXR (Vite + Three.js)
│   ├── index.html
│   ├── src/
│   ├── dist/                # Build statis siap jalan dari Game Selector & GitHub Pages
│   ├── tests/               # Unit test (bun test) & E2E smoke test (Playwright)
│   ├── docs/adr/
│   └── showcase-capture/    # Screenshot gameplay
└── README.md
```

---

## Cara Menjalankan

### A. Menjalankan Kedua Game via Game Selector (Statis)
Karena `LabirinMimir/` adalah aplikasi statis dan `espresso/dist/` sudah dibuild dengan relative base (`./`), cukup jalankan HTTP server statis dari folder root:

```bash
# Menggunakan Node.js / npx
npx serve .

# Atau Python
python -m http.server 8080

# Atau Bun
bunx serve .
```

Lalu buka `http://localhost:3000` (atau `http://localhost:8080`) di browser desktop, mobile, atau browser headset WebXR.

### B. Development & Testing `espresso` (Barista Simulator)
Jika ingin mengubah source code `espresso/src/`:

```bash
cd espresso
bun install
bun run dev        # Dev server Vite (port 5173)
bun run build      # Rebuild bundle statis ke espresso/dist/
bun test           # Unit test RecipeOrderSystem & shaders
bun run test:e2e   # Smoke test Playwright (Desktop & Mobile)
```
