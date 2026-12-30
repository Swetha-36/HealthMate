"""PostGIS Geography helper with dialect-safe typing and spatial distance queries."""
import math
from typing import Optional

from geoalchemy2 import Geography
from sqlalchemy import Text, func
from sqlalchemy.orm import Session


def geo_point_type():
    """First-class PostGIS Geography(Point, 4326) on PostgreSQL; WKT Text in SQLite tests."""
    return Geography(geometry_type="POINT", srid=4326, spatial_index=False).with_variant(Text(), "sqlite")


def to_wkt_point(latitude: float, longitude: float) -> str:
    return f"SRID=4326;POINT({float(longitude)} {float(latitude)})"


def haversine_km(
    lat1: Optional[float],
    lng1: Optional[float],
    lat2: Optional[float],
    lng2: Optional[float],
) -> Optional[float]:
    if lat1 is None or lng1 is None or lat2 is None or lng2 is None:
        return None
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def is_postgres(db: Session) -> bool:
    return db.bind is not None and db.bind.dialect.name == "postgresql"


def st_distance_km_expr(column, latitude: float, longitude: float):
    point = func.ST_GeogFromText(to_wkt_point(latitude, longitude))
    return func.ST_Distance(column, point) / 1000.0


def st_dwithin_km_expr(column, latitude: float, longitude: float, radius_km: float):
    point = func.ST_GeogFromText(to_wkt_point(latitude, longitude))
    return func.ST_DWithin(column, point, float(radius_km) * 1000.0)
