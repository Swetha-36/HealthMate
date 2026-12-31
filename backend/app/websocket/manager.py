"""Role-scoped WebSocket channel manager for emergency and live ambulance tracking."""
import asyncio
from collections import defaultdict
from typing import Any, Dict, Optional, Set, Tuple

from fastapi import WebSocket


class RoomWebSocketManager:
    def __init__(self) -> None:
        self._rooms: Dict[str, Set[WebSocket]] = defaultdict(set)
        self._lock = asyncio.Lock()

    async def connect(self, room: str, websocket: WebSocket) -> None:
        await websocket.accept(subprotocol="healthmate" if "healthmate" in websocket.scope.get("subprotocols", []) else None)
        async with self._lock:
            self._rooms[room].add(websocket)

    async def disconnect(self, room: str, websocket: WebSocket) -> None:
        async with self._lock:
            if room in self._rooms:
                self._rooms[room].discard(websocket)
                if not self._rooms[room]:
                    self._rooms.pop(room, None)

    async def broadcast(self, room: str, event: str, data: Dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._rooms.get(room, ()))
        if not targets:
            return
        payload = {"event": event, "data": data}
        stale: list[WebSocket] = []
        for ws in targets:
            try:
                if not ws.state.authorized():
                    await ws.close(code=4403)
                    stale.append(ws)
                    continue
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                for ws in stale:
                    if room in self._rooms:
                        self._rooms[room].discard(ws)


ws_manager = RoomWebSocketManager()


class ConsultationRoomManager:
    """Tracks per-appointment WebRTC signaling & live chat participants without touching ws_manager."""

    def __init__(self) -> None:
        self._rooms: Dict[str, Dict[WebSocket, Dict[str, Any]]] = defaultdict(dict)
        self._lock = asyncio.Lock()

    async def connect(
        self,
        appointment_id: str,
        websocket: WebSocket,
        *,
        user_id: str,
        role: str,
        name: str,
    ) -> Dict[str, Any]:
        subprotocols = websocket.scope.get("subprotocols", [])
        await websocket.accept(subprotocol="healthmate" if "healthmate" in subprotocols else None)
        entry = {
            "userId": user_id,
            "role": role,
            "name": name,
            "inCall": False,
            "audioEnabled": True,
            "videoEnabled": True,
        }
        async with self._lock:
            self._rooms[appointment_id][websocket] = entry
            return self._snapshot_locked(appointment_id, exclude_user_id=user_id)

    async def disconnect(self, appointment_id: str, websocket: WebSocket) -> Optional[Dict[str, Any]]:
        async with self._lock:
            room = self._rooms.get(appointment_id)
            if not room:
                return None
            removed = room.pop(websocket, None)
            if not room:
                self._rooms.pop(appointment_id, None)
            return removed

    def _snapshot_locked(self, appointment_id: str, exclude_user_id: Optional[str] = None) -> Dict[str, Any]:
        room = self._rooms.get(appointment_id, {})
        participants = list(room.values())
        peers = [p for p in participants if not exclude_user_id or p["userId"] != exclude_user_id]
        return {
            "appointmentId": appointment_id,
            "participants": participants,
            "peerOnline": len(peers) > 0,
            "peerInCall": any(p.get("inCall") for p in peers),
            "peer": peers[0] if peers else None,
        }

    async def get_state(self, appointment_id: str, exclude_user_id: Optional[str] = None) -> Dict[str, Any]:
        async with self._lock:
            return self._snapshot_locked(appointment_id, exclude_user_id=exclude_user_id)

    async def is_peer_online(self, appointment_id: str, sender_user_id: str) -> bool:
        async with self._lock:
            room = self._rooms.get(appointment_id, {})
            return any(p["userId"] != sender_user_id for p in room.values())

    async def update_participant(
        self,
        appointment_id: str,
        websocket: WebSocket,
        **patch: Any,
    ) -> Tuple[Any, Dict[str, Any]]:
        async with self._lock:
            room = self._rooms.get(appointment_id, {})
            entry = room.get(websocket)
            if entry is not None:
                entry.update(patch)
            sender_id = entry["userId"] if entry else None
            return entry, self._snapshot_locked(appointment_id, exclude_user_id=sender_id)

    async def broadcast_room(
        self,
        appointment_id: str,
        event: str,
        data: Dict[str, Any],
        exclude_ws: Optional[WebSocket] = None,
    ) -> None:
        async with self._lock:
            room = self._rooms.get(appointment_id, {})
            targets = [ws for ws in room.keys() if ws is not exclude_ws]
        payload = {"event": event, "data": data}
        stale: list[WebSocket] = []
        for ws in targets:
            try:
                if not ws.state.authorized():
                    await ws.close(code=4403)
                    stale.append(ws)
                    continue
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                active_room = self._rooms.get(appointment_id)
                if active_room:
                    for ws in stale:
                        active_room.pop(ws, None)
                    if not active_room:
                        self._rooms.pop(appointment_id, None)


consultation_manager = ConsultationRoomManager()
