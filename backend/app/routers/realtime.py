"""WebSocket endpoint streaming live incident & agent events."""

from __future__ import annotations

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..services.realtime import manager

router = APIRouter(tags=["realtime"])


@router.websocket("/ws")
async def ws_endpoint(ws: WebSocket) -> None:
    await manager.connect(ws)
    try:
        await ws.send_json({"event": "hello", "payload": {"msg": "RoadSoS live feed ready"}})
        while True:
            # Keep the connection alive; we don't expect client messages but
            # consume them so heartbeats from the browser don't break us.
            await ws.receive_text()
    except WebSocketDisconnect:
        await manager.disconnect(ws)
    except Exception:
        await manager.disconnect(ws)
