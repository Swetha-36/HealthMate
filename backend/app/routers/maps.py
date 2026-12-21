"""Server-side Google Maps Platform proxy router (Places API New, Routes API, Geocoding)."""
from fastapi import APIRouter, Depends, Query, Response

from app.core.config import get_settings
from app.core.dependencies import AuthPrincipal, get_current_user
from app.schemas.emergency_ambulance import (
    MapsGeocodeRequest,
    MapsNearbyPlacesQuery,
    MapsResolveHospitalRequest,
    MapsRouteRequest,
)
from app.services.google_maps_service import google_maps_service

router = APIRouter(prefix="/maps", tags=["Google Maps Proxy"])


@router.get("/status")
def maps_integration_status():
    settings = get_settings()
    return {
        "googleMapsConfigured": bool((settings.google_maps_api_key or "").strip()),
        "services": ["Places API (New)", "Routes API", "Geocoding API"],
        "keyExposedToClient": False,
    }


@router.post("/nearby-places")
async def search_nearby_places_post(
    payload: MapsNearbyPlacesQuery,
    _user: AuthPrincipal = Depends(get_current_user),
):
    places = await google_maps_service.search_nearby_hospitals(
        latitude=payload.latitude,
        longitude=payload.longitude,
        radius_meters=payload.radiusMeters,
        max_results=payload.maxResults,
    )
    return {"places": places, "source": "google_places", "verifiedHealthMate": False}


@router.get("/nearby-places")
async def search_nearby_places_get(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radiusMeters: int = Query(default=5000, ge=500, le=50000),
    maxResults: int = Query(default=10, ge=1, le=20),
    _user: AuthPrincipal = Depends(get_current_user),
):
    places = await google_maps_service.search_nearby_hospitals(
        latitude=lat,
        longitude=lng,
        radius_meters=radiusMeters,
        max_results=maxResults,
    )
    return {"places": places, "source": "google_places", "verifiedHealthMate": False}


@router.get("/place-details/{place_id}")
async def place_details(
    place_id: str,
    _user: AuthPrincipal = Depends(get_current_user),
):
    details = await google_maps_service.get_place_details(place_id)
    return {"place": details}


@router.post("/compute-route")
async def compute_route(
    payload: MapsRouteRequest,
    _user: AuthPrincipal = Depends(get_current_user),
):
    route = await google_maps_service.compute_route(
        origin_lat=payload.originLatitude,
        origin_lng=payload.originLongitude,
        dest_lat=payload.destinationLatitude,
        dest_lng=payload.destinationLongitude,
        travel_mode=payload.travelMode,
    )
    return {"route": route}


@router.post("/geocode")
async def geocode_address(
    payload: MapsGeocodeRequest,
    _user: AuthPrincipal = Depends(get_current_user),
):
    result = await google_maps_service.geocode_address(payload.address)
    return {"geocode": result}


@router.post("/resolve-hospital")
async def resolve_hospital_place(
    payload: MapsResolveHospitalRequest,
    _user: AuthPrincipal = Depends(get_current_user),
):
    resolved = await google_maps_service.resolve_hospital_place(
        name=payload.name,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    return {"resolved": resolved}


@router.get("/place-photo")
async def get_place_photo(
    name: str = Query(min_length=10, max_length=250),
    maxWidthPx: int = Query(default=800, ge=100, le=1600),
):
    img_bytes, media_type = await google_maps_service.fetch_place_photo_bytes(name, maxWidthPx)
    return Response(
        content=img_bytes,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
