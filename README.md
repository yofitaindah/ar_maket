# AR Maket Jakarta

Augmented Reality viewer untuk maket 3D Jakarta menggunakan ArUco marker detection.

## Arsitektur

```
ar-jakarta/
├── frontend/          → Static site (deploy ke Vercel)
│   ├── public/
│   │   ├── markers/   → ArUco marker images (untuk dicetak)
│   │   ├── models/    → GLB 3D building files
│   │   ├── js/        → Vanilla JS modules
│   │   └── css/
│   └── index.html
├── backend/           → FastAPI (deploy ke Railway/Render)
│   ├── app/
│   │   ├── api/       → REST endpoints
│   │   ├── core/      → Config, DB
│   │   ├── models/    → Pydantic schemas
│   │   └── services/  → Business logic (spatial query)
│   └── data/dummy/    → Dummy CityJSON data
└── vercel.json
```

## Cara Kerja

1. **Marker**: 4 ArUco marker dicetak dan ditempel di sudut meja maket
2. **Detection**: Kamera mendeteksi marker → menghitung homografi → tahu posisi maket
3. **Query**: Frontend kirim bounding box ke backend → backend query SQLite spasial
4. **Render**: Building GLB di-overlay sesuai koordinat real-world yang diproyeksikan ke layar

## Setup

### Backend
```bash
cd backend
pip install -r requirements.txt
python -m app.seed_db    # seed dummy data
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
# Tidak perlu build step — pure HTML/JS
# Buka index.html atau serve dengan:
npx serve .
```

### Deploy
```bash
# Frontend → Vercel
vercel --prod

# Backend → Railway
railway up
```

## Konfigurasi Marker

Gunakan ArUco Dictionary: `DICT_4X4_50`

| Marker ID | Posisi di Meja |
|-----------|----------------|
| 0         | Sudut Kiri Atas |
| 1         | Sudut Kanan Atas |
| 2         | Sudut Kanan Bawah |
| 3         | Sudut Kiri Bawah |

Print marker dari `/frontend/public/markers/` ukuran minimal 10×10 cm.

## Koordinat Maket

Maket merepresentasikan batas wilayah DKI Jakarta:
- **Real-world**: 106.68°E – 107.00°E, -6.10°N – -6.37°N
- **Maket**: ±2m × ±2m (sesuaikan di `frontend/public/js/config.js`)
