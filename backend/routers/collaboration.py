"""
Real-time collaboration router for concurrent itinerary editing.
Handles WebSocket connections and live itinerary updates.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, HTTPException, Depends
from fastapi.responses import JSONResponse
import json
import logging
from typing import Dict, List, Set
from datetime import datetime
from bson import ObjectId

from backend.models.itinerary import Itinerary
from backend.models.trip import Trip
from backend.models.participant import Participant, ParticipantStatus
from backend.models.user import User
from backend.models.auth_session import AuthSession
from backend.dependencies.auth import get_current_user
from backend.services.auth_service import decode_access_token
from backend.database import get_database
from bson.errors import InvalidId

logger = logging.getLogger(__name__)

router = APIRouter()

# Connection manager for tracking active WebSocket connections
class ConnectionManager:
    def __init__(self):
        # { itinerary_id: { websocket: (user_id, connection_time) } }
        self.active_connections: Dict[str, Dict[WebSocket, tuple]] = {}
        # { itinerary_id: last_version }
        self.version_map: Dict[str, int] = {}
    
    async def connect(self, websocket: WebSocket, itinerary_id: str, user_id: str):
        """Register a new WebSocket connection."""
        await websocket.accept()
        
        if itinerary_id not in self.active_connections:
            self.active_connections[itinerary_id] = {}
            self.version_map[itinerary_id] = 0
        
        self.active_connections[itinerary_id][websocket] = (user_id, datetime.utcnow().isoformat())
        logger.info(f"User {user_id} connected to itinerary {itinerary_id}")
    
    def disconnect(self, websocket: WebSocket, itinerary_id: str):
        """Unregister a WebSocket connection."""
        if itinerary_id in self.active_connections:
            if websocket in self.active_connections[itinerary_id]:
                user_id, _ = self.active_connections[itinerary_id][websocket]
                del self.active_connections[itinerary_id][websocket]
                logger.info(f"User {user_id} disconnected from itinerary {itinerary_id}")
                
                # Clean up empty rooms
                if not self.active_connections[itinerary_id]:
                    del self.active_connections[itinerary_id]
                    del self.version_map[itinerary_id]
    
    async def broadcast(self, itinerary_id: str, message: dict, exclude_ws: WebSocket = None):
        """Broadcast a message to all users editing the same itinerary."""
        if itinerary_id not in self.active_connections:
            return
        
        disconnected = []
        for ws in self.active_connections[itinerary_id]:
            if exclude_ws and ws == exclude_ws:
                continue
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting to WebSocket: {e}")
                disconnected.append(ws)
        
        # Clean up disconnected connections
        for ws in disconnected:
            self.disconnect(ws, itinerary_id)
    
    def get_active_users(self, itinerary_id: str) -> List[dict]:
        """Get list of users currently editing the itinerary."""
        if itinerary_id not in self.active_connections:
            return []
        
        users = []
        for ws, (user_id, connect_time) in self.active_connections[itinerary_id].items():
            users.append({
                "user_id": user_id,
                "connected_at": connect_time
            })
        return users
    
    def increment_version(self, itinerary_id: str) -> int:
        """Increment and return the version number for an itinerary."""
        if itinerary_id not in self.version_map:
            self.version_map[itinerary_id] = 0
        self.version_map[itinerary_id] += 1
        return self.version_map[itinerary_id]
    
    def get_version(self, itinerary_id: str) -> int:
        """Get current version number for an itinerary."""
        return self.version_map.get(itinerary_id, 0)


manager = ConnectionManager()


async def _require_itinerary_access(itinerary_id: str, user: User) -> Itinerary:
    """Return an itinerary only when the caller owns or accepted the trip."""
    try:
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
    except InvalidId as exc:
        raise HTTPException(status_code=400, detail="Invalid itinerary ID format") from exc
    if not itinerary:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    try:
        trip = await Trip.get(ObjectId(itinerary.trip_id))
    except InvalidId as exc:
        raise HTTPException(status_code=404, detail="Trip not found") from exc
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id == str(user.id):
        return itinerary
    participant = await Participant.find_one(
        {
            "trip_id": str(trip.id),
            "user_id": str(user.id),
            "status": ParticipantStatus.ACCEPTED.value,
        }
    )
    if not participant:
        raise HTTPException(status_code=403, detail="You do not have access to this itinerary")
    return itinerary


@router.websocket("/ws/itinerary/{itinerary_id}")
async def websocket_itinerary_endpoint(websocket: WebSocket, itinerary_id: str, token: str = None):
    """
    WebSocket endpoint for real-time itinerary collaboration.
    
    Message format:
    {
        "type": "update" | "cursor" | "presence" | "ping",
        "data": { ... },
        "version": int
    }
    """
    
    token = token or websocket.cookies.get("access_token")
    if not token:
        await websocket.close(code=4001, reason="Token required")
        return

    payload = decode_access_token(token)
    user_id = payload.get("sub") if payload else None
    if not user_id:
        await websocket.close(code=4001, reason="Invalid token")
        return

    session_id = payload.get("sid") if payload else None
    if session_id:
        try:
            session = await AuthSession.get(ObjectId(session_id))
        except Exception:
            session = None
        if not session or session.user_id != user_id or session.revoked_at or session.expires_at <= datetime.utcnow():
            await websocket.close(code=4001, reason="Session revoked")
            return

    try:
        user = await User.get(ObjectId(user_id))
        itinerary = await Itinerary.get(ObjectId(itinerary_id))
        trip = await Trip.get(ObjectId(itinerary.trip_id)) if itinerary else None
    except Exception:
        await websocket.close(code=4004, reason="Itinerary not found")
        return

    if not user or not user.is_active or not itinerary or not trip:
        await websocket.close(code=4003, reason="Access denied")
        return

    participant = await Participant.find_one(
        {
            "trip_id": itinerary.trip_id,
            "user_id": str(user_id),
            "status": ParticipantStatus.ACCEPTED.value,
        }
    )
    if trip.owner_id != str(user_id) and participant is None:
        await websocket.close(code=4003, reason="Access denied")
        return
    
    try:
        # Connect and broadcast presence
        await manager.connect(websocket, itinerary_id, user_id)
        
        # Send current active users to newcomer
        active_users = manager.get_active_users(itinerary_id)
        await websocket.send_json({
            "type": "presence",
            "data": {"users": active_users},
            "version": manager.get_version(itinerary_id)
        })
        
        # Broadcast that a new user joined
        await manager.broadcast(
            itinerary_id,
            {
                "type": "user_joined",
                "data": {"user_id": user_id},
                "version": manager.get_version(itinerary_id)
            },
            exclude_ws=websocket
        )
        
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            message_type = message.get("type")
            
            if message_type == "update":
                # Itinerary update from user
                update_data = message.get("data", {})
                version = manager.increment_version(itinerary_id)
                
                # Broadcast update to all collaborators
                await manager.broadcast(
                    itinerary_id,
                    {
                        "type": "update",
                        "data": update_data,
                        "version": version,
                        "user_id": user_id,
                        "timestamp": datetime.utcnow().isoformat()
                    },
                    exclude_ws=websocket
                )
            
            elif message_type == "cursor":
                # User's cursor/selection position
                cursor_data = message.get("data", {})
                await manager.broadcast(
                    itinerary_id,
                    {
                        "type": "cursor",
                        "data": cursor_data,
                        "user_id": user_id
                    },
                    exclude_ws=websocket
                )
            
            elif message_type == "ping":
                # Keep-alive ping
                await websocket.send_json({"type": "pong"})
    
    except WebSocketDisconnect:
        manager.disconnect(websocket, itinerary_id)
        
        # Broadcast user left
        await manager.broadcast(
            itinerary_id,
            {
                "type": "user_left",
                "data": {"user_id": user_id},
                "version": manager.get_version(itinerary_id)
            }
        )
    
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        manager.disconnect(websocket, itinerary_id)


@router.get("/itineraries/{itinerary_id}/collaborators")
async def get_collaborators(
    itinerary_id: str,
    current_user: User = Depends(get_current_user)
) -> dict:
    """
    Get list of users currently collaborating on an itinerary.
    """
    await _require_itinerary_access(itinerary_id, current_user)
    collaborators = manager.get_active_users(itinerary_id)
    
    return {
        "itinerary_id": itinerary_id,
        "collaborators": collaborators,
        "count": len(collaborators),
        "version": manager.get_version(itinerary_id)
    }
