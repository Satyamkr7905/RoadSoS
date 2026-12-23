"""Simple in-process WebSocket pub-sub for realtime dashboard updates."""

from __future__ import annotations

import asyncio
import json
from datetime import datetime
from typing import Any, Set

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: Set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._connections.add(ws)

    async def disconnect(self, ws: WebSocket) -> None:
        async with self._lock:
            self._connections.discard(ws)

    async def broadcast(self, event: str, payload: Any) -> None:
        message = json.dumps(
            {
                "event": event,
                "payload": payload,
                "ts": datetime.utcnow().isoformat() + "Z",
            },
            default=str,
        )
        dead: list[WebSocket] = []
        async with self._lock:
            connections = list(self._connections)
        for ws in connections:
            try:
                await ws.send_text(message)
            except Exception:
                dead.append(ws)
        if dead:
            async with self._lock:
                for ws in dead:
                    self._connections.discard(ws)


manager = ConnectionManager()
