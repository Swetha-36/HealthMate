"""Server-side Google Maps Platform client (Places API New, Routes API, Geocoding API).

Never exposes Google API credentials to the React Native frontend. Keeps external
Google Places results strictly separated from HealthMate verified hospitals.
"""
import math
import re
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings

_VALID_PHOTO_NAME_RE = re.compile(r"^places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+$")


def _build_place_photo_proxy_url(photo_name: Optional[str], max_width_px: int = 800) -> Optional[str]:
    if not photo_name or not _VALID_PHOTO_NAME_RE.match(photo_name):
        return None
    return f"/api/v1/maps/place-photo?name={quote(photo_name, safe='')}&maxWidthPx={max_width_px}"


def _extract_photos(place_obj: Dict[str, Any]) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    for ph in (place_obj.get("photos") or [])[:5]:
        name = ph.get("name")
        proxy_url = _build_place_photo_proxy_url(name)
        if proxy_url:
            attrs = ph.get("authorAttributions") or []
            out.append(
                {
                    "name": name,
                    "url": proxy_url,
                    "widthPx": ph.get("widthPx"),
                    "heightPx": ph.get("heightPx"),
                    "attribution": attrs[0].get("displayName") if attrs else None,
                }
            )
    return out


def _require_maps_key() -> str:
    key = (get_settings().google_maps_api_key or "").strip()
    if not key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google Maps Platform API key is not configured on the backend server.",
        )
    return key


def _map_upstream_error(response: httpx.Response, service_label: str) -> HTTPException:
    if response.status_code == 429:
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"{service_label} rate limit exceeded. Please retry shortly.",
        )
    if response.status_code in (401, 403):
        return HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"{service_label} rejected backend credentials or API enablement.",
        )
    return HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail=f"{service_label} returned HTTP {response.status_code}.",
    )


def _parse_google_duration_seconds(duration_str: Optional[str]) -> Optional[int]:
    if not duration_str:
        return None
    raw = str(duration_str).strip()
    if raw.endswith("s"):
        try:
            return max(1, math.ceil(float(raw[:-1])))
        except ValueError:
            return None
    return None


class GoogleMapsService:
    async def search_nearby_hospitals(
        self,
        latitude: float,
        longitude: float,
        radius_meters: int = 5000,
        max_results: int = 10,
    ) -> List[Dict[str, Any]]:
        api_key = _require_maps_key()
        settings = get_settings()
        url = f"{settings.google_places_base_url.rstrip('/')}/places:searchNearby"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": (
                "places.id,places.displayName,places.formattedAddress,"
                "places.location,places.nationalPhoneNumber,places.regularOpeningHours,"
                "places.primaryType,places.businessStatus,places.photos"
            ),
        }
        payload = {
            "includedTypes": ["hospital", "emergency_room"],
            "maxResultCount": max_results,
            "locationRestriction": {
                "circle": {
                    "center": {"latitude": latitude, "longitude": longitude},
                    "radius": float(radius_meters),
                }
            },
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=headers, json=payload)

        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Places API")

        data = resp.json()
        places = data.get("places") or []
        results: List[Dict[str, Any]] = []
        for p in places:
            loc = p.get("location") or {}
            photos = _extract_photos(p)
            results.append(
                {
                    "source": "google_places",
                    "verifiedHealthMate": False,
                    "placeId": p.get("id"),
                    "name": (p.get("displayName") or {}).get("text") or "Hospital",
                    "address": p.get("formattedAddress") or "",
                    "coordinates": (
                        {"latitude": loc.get("latitude"), "longitude": loc.get("longitude")}
                        if loc.get("latitude") is not None and loc.get("longitude") is not None
                        else None
                    ),
                    "phone": p.get("nationalPhoneNumber") or "",
                    "openNow": (p.get("regularOpeningHours") or {}).get("openNow"),
                    "businessStatus": p.get("businessStatus"),
                    "primaryType": p.get("primaryType"),
                    "photoUrl": photos[0]["url"] if photos else None,
                    "photos": photos,
                }
            )
        return results

    async def get_place_details(self, place_id: str) -> Dict[str, Any]:
        api_key = _require_maps_key()
        settings = get_settings()
        clean_id = place_id.replace("places/", "").strip()
        url = f"{settings.google_places_base_url.rstrip('/')}/places/{clean_id}"
        headers = {
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": (
                "id,displayName,formattedAddress,location,nationalPhoneNumber,"
                "internationalPhoneNumber,websiteUri,regularOpeningHours,businessStatus,photos"
            ),
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url, headers=headers)

        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Places Details API")

        p = resp.json()
        loc = p.get("location") or {}
        photos = _extract_photos(p)
        return {
            "source": "google_places",
            "verifiedHealthMate": False,
            "placeId": p.get("id") or clean_id,
            "name": (p.get("displayName") or {}).get("text") or "",
            "address": p.get("formattedAddress") or "",
            "coordinates": (
                {"latitude": loc.get("latitude"), "longitude": loc.get("longitude")}
                if loc.get("latitude") is not None and loc.get("longitude") is not None
                else None
            ),
            "phone": p.get("internationalPhoneNumber") or p.get("nationalPhoneNumber") or "",
            "websiteUri": p.get("websiteUri") or "",
            "weekdayDescriptions": (p.get("regularOpeningHours") or {}).get("weekdayDescriptions") or [],
            "openNow": (p.get("regularOpeningHours") or {}).get("openNow"),
            "businessStatus": p.get("businessStatus"),
            "photoUrl": photos[0]["url"] if photos else None,
            "photos": photos,
        }

    async def resolve_hospital_place(
        self,
        name: str,
        latitude: float,
        longitude: float,
    ) -> Optional[Dict[str, Any]]:
        api_key = _require_maps_key()
        settings = get_settings()
        url = f"{settings.google_places_base_url.rstrip('/')}/places:searchText"
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.regularOpeningHours,places.photos",
        }
        payload = {
            "textQuery": name,
            "includedType": "hospital",
            "maxResultCount": 1,
            "locationBias": {
                "circle": {
                    "center": {"latitude": latitude, "longitude": longitude},
                    "radius": 3000.0,
                }
            },
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=headers, json=payload)

        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Places Text Search API")

        places = resp.json().get("places") or []
        if not places:
            return None
        match = places[0]
        photos = _extract_photos(match)
        return {
            "placeId": match.get("id"),
            "matchedName": (match.get("displayName") or {}).get("text") or name,
            "formattedAddress": match.get("formattedAddress") or "",
            "openNow": (match.get("regularOpeningHours") or {}).get("openNow"),
            "photoUrl": photos[0]["url"] if photos else None,
            "photos": photos,
        }

    async def fetch_place_photo_bytes(
        self,
        photo_name: str,
        max_width_px: int = 800,
    ) -> tuple[bytes, str]:
        if not _VALID_PHOTO_NAME_RE.match(photo_name or ""):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid Google Places photo resource name.",
            )
        api_key = _require_maps_key()
        settings = get_settings()
        clamped_w = max(100, min(1600, int(max_width_px)))
        url = f"{settings.google_places_base_url.rstrip('/')}/{photo_name}/media"
        params = {"maxWidthPx": str(clamped_w), "key": api_key}
        async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
            resp = await client.get(url, params=params)
        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Places Photo API")
        content_type = resp.headers.get("content-type", "image/jpeg").split(";")[0].strip()
        if not content_type.startswith("image/"):
            content_type = "image/jpeg"
        return resp.content, content_type

    async def compute_route(
        self,
        origin_lat: float,
        origin_lng: float,
        dest_lat: float,
        dest_lng: float,
        travel_mode: str = "DRIVE",
    ) -> Dict[str, Any]:
        api_key = _require_maps_key()
        settings = get_settings()
        headers = {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": api_key,
            "X-Goog-FieldMask": "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline",
        }
        payload = {
            "origin": {"location": {"latLng": {"latitude": origin_lat, "longitude": origin_lng}}},
            "destination": {"location": {"latLng": {"latitude": dest_lat, "longitude": dest_lng}}},
            "travelMode": travel_mode,
            "routingPreference": "TRAFFIC_AWARE" if travel_mode == "DRIVE" else "ROUTING_PREFERENCE_UNSPECIFIED",
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(settings.google_routes_base_url, headers=headers, json=payload)

        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Routes API")

        routes = resp.json().get("routes") or []
        if not routes:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No drivable route found between the specified coordinates.",
            )
        route = routes[0]
        distance_meters = int(route.get("distanceMeters") or 0)
        duration_sec = _parse_google_duration_seconds(route.get("duration"))
        return {
            "source": "google_routes",
            "distanceMeters": distance_meters,
            "distanceKm": round(distance_meters / 1000.0, 2),
            "durationSeconds": duration_sec,
            "etaMinutes": max(1, math.ceil(duration_sec / 60.0)) if duration_sec else None,
            "encodedPolyline": (route.get("polyline") or {}).get("encodedPolyline"),
        }

    async def geocode_address(self, address: str) -> Dict[str, Any]:
        api_key = _require_maps_key()
        settings = get_settings()
        params = {"address": address, "key": api_key}
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(settings.google_geocode_base_url, params=params)

        if resp.status_code >= 400:
            raise _map_upstream_error(resp, "Google Geocoding API")

        payload = resp.json()
        results = payload.get("results") or []
        if not results:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Could not geocode address: {address}",
            )
        top = results[0]
        loc = (top.get("geometry") or {}).get("location") or {}
        return {
            "source": "google_geocoding",
            "formattedAddress": top.get("formatted_address") or address,
            "placeId": top.get("place_id"),
            "coordinates": {"latitude": loc.get("lat"), "longitude": loc.get("lng")},
        }


google_maps_service = GoogleMapsService()
