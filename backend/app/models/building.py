# backend/app/models/building.py
from pydantic import BaseModel, Field
from typing import Optional


class BuildingOut(BaseModel):
    id: str
    cityjson_id: Optional[str] = None
    name: Optional[str] = None
    function: Optional[str] = None
    floors: Optional[int] = None
    height_m: Optional[float] = None
    lat: float
    lng: float
    glb_url: Optional[str] = None
    scale_factor: float = 1.0

    class Config:
        from_attributes = True


class BuildingsResponse(BaseModel):
    buildings: list[BuildingOut]
    total: int
    bbox: dict


class BuildingDetailOut(BuildingOut):
    footprint_json: Optional[str] = None
    source: Optional[str] = None
    created_at: Optional[str] = None
