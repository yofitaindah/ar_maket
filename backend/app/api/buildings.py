# backend/app/api/buildings.py
from fastapi import APIRouter, Query, HTTPException, Depends
from typing import Optional
import aiosqlite

from app.core.database import get_db
from app.models.building import BuildingOut, BuildingsResponse, BuildingDetailOut

router = APIRouter()


@router.get("/buildings", response_model=BuildingsResponse)
async def get_buildings(
    min_lat: float = Query(..., description="Batas selatan (latitude minimum)"),
    max_lat: float = Query(..., description="Batas utara (latitude maximum)"),
    min_lng: float = Query(..., description="Batas barat (longitude minimum)"),
    max_lng: float = Query(..., description="Batas timur (longitude maximum)"),
    limit: int  = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    function: Optional[str] = Query(None, description="Filter fungsi bangunan"),
    min_height: Optional[float] = Query(None),
    db: aiosqlite.Connection = Depends(get_db),
):
    """
    Query bangunan dalam bounding box (lat/lng).
    Hanya mengembalikan bangunan yang ada di database
    (match dengan maket — tidak semua bangunan real world ada).
    """
    # Build query dinamis
    conditions = [
        "lat BETWEEN :min_lat AND :max_lat",
        "lng BETWEEN :min_lng AND :max_lng",
    ]
    params: dict = {
        "min_lat": min_lat, "max_lat": max_lat,
        "min_lng": min_lng, "max_lng": max_lng,
        "limit": limit, "offset": offset,
    }

    if function:
        conditions.append("function = :function")
        params["function"] = function

    if min_height is not None:
        conditions.append("height_m >= :min_height")
        params["min_height"] = min_height

    where_clause = " AND ".join(conditions)

    # Count total
    count_sql = f"SELECT COUNT(*) FROM buildings WHERE {where_clause}"
    cursor = await db.execute(count_sql, params)
    total = (await cursor.fetchone())[0]

    # Fetch buildings
    sql = f"""
        SELECT id, cityjson_id, name, function, floors,
               height_m, lat, lng, glb_url, scale_factor
        FROM buildings
        WHERE {where_clause}
        ORDER BY height_m DESC NULLS LAST
        LIMIT :limit OFFSET :offset
    """
    cursor = await db.execute(sql, params)
    rows = await cursor.fetchall()

    buildings = [BuildingOut(**dict(row)) for row in rows]

    return BuildingsResponse(
        buildings=buildings,
        total=total,
        bbox={"min_lat": min_lat, "max_lat": max_lat, "min_lng": min_lng, "max_lng": max_lng},
    )


@router.get("/buildings/{building_id}", response_model=BuildingDetailOut)
async def get_building_detail(
    building_id: str,
    db: aiosqlite.Connection = Depends(get_db),
):
    """Detail satu bangunan (termasuk footprint GeoJSON)"""
    cursor = await db.execute(
        "SELECT * FROM buildings WHERE id = ?",
        (building_id,)
    )
    row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Building {building_id} not found")

    return BuildingDetailOut(**dict(row))


@router.get("/buildings/stats/summary")
async def get_stats(db: aiosqlite.Connection = Depends(get_db)):
    """Statistik database bangunan"""
    cursor = await db.execute("""
        SELECT
            COUNT(*) as total,
            AVG(height_m) as avg_height,
            MAX(height_m) as max_height,
            COUNT(DISTINCT function) as function_types
        FROM buildings
    """)
    row = await cursor.fetchone()
    return dict(row)
