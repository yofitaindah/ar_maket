# backend/app/core/database.py
import aiosqlite
import os
from pathlib import Path

DB_PATH = os.getenv("DB_PATH", str(Path(__file__).parent.parent.parent / "data" / "jakarta.db"))


async def get_db() -> aiosqlite.Connection:
    """Dependency: buka koneksi SQLite per-request"""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        # Enable foreign keys
        await db.execute("PRAGMA foreign_keys = ON")
        yield db


async def init_db():
    """Buat tabel jika belum ada"""
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)

    async with aiosqlite.connect(DB_PATH) as db:
        await db.executescript("""
            CREATE TABLE IF NOT EXISTS buildings (
                id              TEXT PRIMARY KEY,
                cityjson_id     TEXT,
                name            TEXT,
                function        TEXT,
                floors          INTEGER,
                height_m        REAL,
                lat             REAL NOT NULL,
                lng             REAL NOT NULL,
                footprint_json  TEXT,   -- GeoJSON Polygon string
                glb_url         TEXT,   -- URL ke file GLB (optional)
                scale_factor    REAL DEFAULT 1.0,
                source          TEXT DEFAULT 'cityjson',
                created_at      TEXT DEFAULT (datetime('now'))
            );

            -- Index spasial manual (bounding box query)
            CREATE INDEX IF NOT EXISTS idx_buildings_lat  ON buildings(lat);
            CREATE INDEX IF NOT EXISTS idx_buildings_lng  ON buildings(lng);
            CREATE INDEX IF NOT EXISTS idx_buildings_bbox ON buildings(lat, lng);
        """)
        await db.commit()
        print(f"[DB] SQLite ready: {DB_PATH}")
