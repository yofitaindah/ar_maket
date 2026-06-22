#!/usr/bin/env python3
"""
seed_db.py — Seed database dengan dummy bangunan Jakarta

Usage:
    cd backend
    python -m app.seed_db                    # seed dummy
    python -m app.seed_db --cityjson FILE    # import dari CityJSON
    python -m app.seed_db --glb-dir DIR      # scan folder GLB
"""
import asyncio
import json
import sqlite3
import argparse
import uuid
import os
import sys
from pathlib import Path

DB_PATH = os.getenv("DB_PATH", str(Path(__file__).parent.parent / "data" / "jakarta.db"))

# ── Dummy bangunan ikonik Jakarta ──────────────────────────────────────────
DUMMY_BUILDINGS = [
    {
        "id": "bldg-001",
        "cityjson_id": "JKT-GBK-001",
        "name": "Gelora Bung Karno",
        "function": "Sports",
        "floors": 4,
        "height_m": 40.0,
        "lat": -6.2183,
        "lng": 106.8023,
        "glb_url": None,
    },
    {
        "id": "bldg-002",
        "cityjson_id": "JKT-MN-001",
        "name": "Monumen Nasional (Monas)",
        "function": "Monument",
        "floors": 1,
        "height_m": 132.0,
        "lat": -6.1754,
        "lng": 106.8272,
        "glb_url": None,
    },
    {
        "id": "bldg-003",
        "cityjson_id": "JKT-WTC-001",
        "name": "World Trade Centre Jakarta",
        "function": "Office",
        "floors": 26,
        "height_m": 105.0,
        "lat": -6.2247,
        "lng": 106.8218,
        "glb_url": None,
    },
    {
        "id": "bldg-004",
        "cityjson_id": "JKT-SCBD-001",
        "name": "Pacific Place SCBD",
        "function": "Commercial",
        "floors": 8,
        "height_m": 45.0,
        "lat": -6.2270,
        "lng": 106.8106,
        "glb_url": None,
    },
    {
        "id": "bldg-005",
        "cityjson_id": "JKT-GI-001",
        "name": "Grand Indonesia",
        "function": "Commercial",
        "floors": 57,
        "height_m": 250.0,
        "lat": -6.1950,
        "lng": 106.8213,
        "glb_url": None,
    },
    {
        "id": "bldg-006",
        "cityjson_id": "JKT-SHB-001",
        "name": "Sahid Sudirman Center",
        "function": "Mixed",
        "floors": 70,
        "height_m": 285.0,
        "lat": -6.2028,
        "lng": 106.8204,
        "glb_url": None,
    },
    {
        "id": "bldg-007",
        "cityjson_id": "JKT-BNI-001",
        "name": "BNI City Tower",
        "function": "Office",
        "floors": 46,
        "height_m": 190.0,
        "lat": -6.2002,
        "lng": 106.8199,
        "glb_url": None,
    },
    {
        "id": "bldg-008",
        "cityjson_id": "JKT-PB-001",
        "name": "Pertamina Building",
        "function": "Office",
        "floors": 42,
        "height_m": 175.0,
        "lat": -6.2175,
        "lng": 106.8175,
        "glb_url": None,
    },
    {
        "id": "bldg-009",
        "cityjson_id": "JKT-KH-001",
        "name": "Kota Tua Jakarta",
        "function": "Heritage",
        "floors": 3,
        "height_m": 15.0,
        "lat": -6.1352,
        "lng": 106.8133,
        "glb_url": None,
    },
    {
        "id": "bldg-010",
        "cityjson_id": "JKT-SI-001",
        "name": "Istiqlal Mosque",
        "function": "Religious",
        "floors": 5,
        "height_m": 66.0,
        "lat": -6.1700,
        "lng": 106.8314,
        "glb_url": None,
    },
    {
        "id": "bldg-011",
        "cityjson_id": "JKT-KTD-001",
        "name": "Katedral Jakarta",
        "function": "Religious",
        "floors": 3,
        "height_m": 60.0,
        "lat": -6.1704,
        "lng": 106.8319,
        "glb_url": None,
    },
    {
        "id": "bldg-012",
        "cityjson_id": "JKT-TMII-001",
        "name": "TMII - Anjungan",
        "function": "Tourism",
        "floors": 2,
        "height_m": 20.0,
        "lat": -6.3024,
        "lng": 106.8951,
        "glb_url": None,
    },
]


def seed_dummy(db_path: str):
    """Insert dummy bangunan"""
    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    # Buat tabel
    cursor.executescript("""
        CREATE TABLE IF NOT EXISTS buildings (
            id              TEXT PRIMARY KEY,
            cityjson_id     TEXT,
            name            TEXT,
            function        TEXT,
            floors          INTEGER,
            height_m        REAL,
            lat             REAL NOT NULL,
            lng             REAL NOT NULL,
            footprint_json  TEXT,
            glb_url         TEXT,
            scale_factor    REAL DEFAULT 1.0,
            source          TEXT DEFAULT 'cityjson',
            created_at      TEXT DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_buildings_bbox ON buildings(lat, lng);
    """)

    inserted = 0
    for b in DUMMY_BUILDINGS:
        cursor.execute("""
            INSERT OR REPLACE INTO buildings
            (id, cityjson_id, name, function, floors, height_m, lat, lng, glb_url, source)
            VALUES (:id, :cityjson_id, :name, :function, :floors, :height_m, :lat, :lng, :glb_url, 'dummy')
        """, b)
        inserted += 1

    conn.commit()
    conn.close()
    print(f"✓ Inserted {inserted} dummy buildings → {db_path}")


def import_cityjson(cityjson_path: str, db_path: str):
    """
    Import bangunan dari file CityJSON.

    CityJSON spec: https://www.cityjson.org/specs/
    Kita ambil:
     - CityObjects dengan type "Building" atau "BuildingPart"
     - Geographical extent dari metadata
     - Tinggi dari attributes atau bounding box Z
    """
    with open(cityjson_path) as f:
        data = json.load(f)

    vertices = data.get("vertices", [])
    city_objects = data.get("CityObjects", {})
    transform = data.get("transform", {"scale": [1,1,1], "translate": [0,0,0]})
    scale = transform.get("scale", [1,1,1])
    translate = transform.get("translate", [0,0,0])

    def real_coord(v_idx):
        v = vertices[v_idx]
        return [
            v[0] * scale[0] + translate[0],
            v[1] * scale[1] + translate[1],
            v[2] * scale[2] + translate[2],
        ]

    buildings = []
    for obj_id, obj in city_objects.items():
        if obj.get("type") not in ("Building", "BuildingPart"):
            continue

        attrs = obj.get("attributes", {})

        # Kumpulkan semua vertices dari geometri
        all_coords = []
        for geom in obj.get("geometry", []):
            for boundary_group in geom.get("boundaries", []):
                for face in (boundary_group if isinstance(boundary_group[0], list) else [boundary_group]):
                    for v_idx in (face if isinstance(face[0], int) else face[0]):
                        all_coords.append(real_coord(v_idx))

        if not all_coords:
            continue

        # Centroid horizontal
        lngs = [c[0] for c in all_coords]
        lats = [c[1] for c in all_coords]
        zs   = [c[2] for c in all_coords]

        lng = sum(lngs) / len(lngs)
        lat = sum(lats) / len(lats)
        height_m = max(zs) - min(zs) if zs else attrs.get("measuredHeight")

        buildings.append({
            "id": str(uuid.uuid5(uuid.NAMESPACE_DNS, obj_id)),
            "cityjson_id": obj_id,
            "name": attrs.get("name") or attrs.get("usage") or obj_id,
            "function": attrs.get("function") or attrs.get("usage"),
            "floors": attrs.get("storeysAboveGround"),
            "height_m": round(height_m, 2) if height_m else None,
            "lat": round(lat, 7),
            "lng": round(lng, 7),
            "glb_url": None,
            "source": "cityjson",
        })

    # Insert ke DB
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    cursor.executemany("""
        INSERT OR REPLACE INTO buildings
        (id, cityjson_id, name, function, floors, height_m, lat, lng, glb_url, source)
        VALUES (:id, :cityjson_id, :name, :function, :floors, :height_m, :lat, :lng, :glb_url, :source)
    """, buildings)
    conn.commit()
    conn.close()
    print(f"✓ Imported {len(buildings)} buildings from {cityjson_path}")


def register_glb_urls(glb_dir: str, base_url: str, db_path: str):
    """
    Scan folder GLB dan update database dengan URL-nya.
    Konvensi nama file: {cityjson_id}.glb atau {building_id}.glb
    """
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    updated = 0

    for fname in os.listdir(glb_dir):
        if not fname.endswith(".glb"):
            continue
        stem = fname[:-4]
        glb_url = f"{base_url.rstrip('/')}/{fname}"

        # Coba match by cityjson_id dulu, lalu id
        r = cursor.execute("UPDATE buildings SET glb_url=? WHERE cityjson_id=?", (glb_url, stem))
        if r.rowcount == 0:
            cursor.execute("UPDATE buildings SET glb_url=? WHERE id=?", (glb_url, stem))
        updated += r.rowcount

    conn.commit()
    conn.close()
    print(f"✓ Registered {updated} GLB URLs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--cityjson", help="Path ke file CityJSON")
    parser.add_argument("--glb-dir",  help="Folder berisi file GLB")
    parser.add_argument("--glb-base-url", default="https://ar-jakarta-api.railway.app/models",
                        help="Base URL untuk GLB files")
    args = parser.parse_args()

    if args.cityjson:
        import_cityjson(args.cityjson, DB_PATH)
    elif args.glb_dir:
        register_glb_urls(args.glb_dir, args.glb_base_url, DB_PATH)
    else:
        seed_dummy(DB_PATH)
