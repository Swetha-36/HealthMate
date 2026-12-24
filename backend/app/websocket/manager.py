"""Role-scoped WebSocket channel manager for emergency and live ambulance tracking."""
import asyncio
from collections import defaultdict
from typing import Any, Dict, Set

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
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                for ws in stale:
                    if room in self._rooms:
                        self._rooms[room].discard(ws)


ws_manager = RoomWebSocketManager()
