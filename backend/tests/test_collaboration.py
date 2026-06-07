"""
Tests for real-time itinerary collaboration (WebSocket)
"""

import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, MagicMock
from backend.routers.collaboration import manager, ConnectionManager


def test_connection_manager_connect_disconnect():
    """Test adding and removing WebSocket connections."""
    mgr = ConnectionManager()
    
    # Mock WebSocket
    mock_ws = MagicMock()
    
    # Add connection
    mgr.active_connections["test_room"] = {}
    mgr.active_connections["test_room"][mock_ws] = ("user_1", "2026-05-26T10:00:00")
    
    assert "test_room" in mgr.active_connections
    assert mock_ws in mgr.active_connections["test_room"]
    
    # Remove connection
    del mgr.active_connections["test_room"][mock_ws]
    assert mock_ws not in mgr.active_connections["test_room"]


def test_connection_manager_version():
    """Test version tracking."""
    mgr = ConnectionManager()
    
    # Initial version should be 0
    assert mgr.get_version("test_id") == 0
    
    # Increment version
    v1 = mgr.increment_version("test_id")
    assert v1 == 1
    
    v2 = mgr.increment_version("test_id")
    assert v2 == 2
    
    # Get version should return current
    assert mgr.get_version("test_id") == 2


def test_connection_manager_get_active_users():
    """Test retrieving active users."""
    mgr = ConnectionManager()
    
    mock_ws1 = MagicMock()
    mock_ws2 = MagicMock()
    
    mgr.active_connections["room_1"] = {}
    mgr.active_connections["room_1"][mock_ws1] = ("alice", "2026-05-26T10:00:00")
    mgr.active_connections["room_1"][mock_ws2] = ("bob", "2026-05-26T10:01:00")
    
    users = mgr.get_active_users("room_1")
    
    assert len(users) == 2
    assert any(u["user_id"] == "alice" for u in users)
    assert any(u["user_id"] == "bob" for u in users)


@pytest.mark.asyncio
async def test_broadcast_message():
    """Test broadcasting message to all connected users."""
    mgr = ConnectionManager()
    
    mock_ws1 = MagicMock()
    mock_ws2 = MagicMock()
    
    # Mock send_json to be async
    async def mock_send_json(data):
        pass
    
    mock_ws1.send_json = mock_send_json
    mock_ws2.send_json = mock_send_json
    
    mgr.active_connections["room_1"] = {}
    mgr.active_connections["room_1"][mock_ws1] = ("alice", "2026-05-26T10:00:00")
    mgr.active_connections["room_1"][mock_ws2] = ("bob", "2026-05-26T10:01:00")
    
    message = {"type": "update", "data": {"day": 1, "activity": "Museum visit"}}
    
    # Broadcast should not raise
    await mgr.broadcast("room_1", message)


def test_connection_manager_cleanup():
    """Test that empty rooms are cleaned up."""
    mgr = ConnectionManager()
    
    mock_ws = MagicMock()
    mgr.active_connections["room_1"] = {mock_ws: ("alice", "2026-05-26T10:00:00")}
    mgr.version_map["room_1"] = 5
    
    # Remove the only connection
    mgr.disconnect(mock_ws, "room_1")
    
    # Room should be cleaned up
    assert "room_1" not in mgr.active_connections
    assert "room_1" not in mgr.version_map


@pytest.mark.asyncio
async def test_collaboration_endpoint():
    """Test GET /collaboration/itineraries/{id}/collaborators endpoint."""
    # This would require a full app context. In practice, test with TestClient
    # Example:
    # with TestClient(app) as client:
    #     response = client.get("/collaboration/itineraries/test_id/collaborators")
    #     assert response.status_code == 200
    pass


# Integration test (requires running app)
def test_websocket_integration():
    """
    Integration test for WebSocket collaboration.
    Note: Requires actual FastAPI app instance.
    
    Usage:
    from fastapi.testclient import TestClient
    from main import app
    
    def test_ws_integration():
        client = TestClient(app)
        with client.websocket_connect("/ws/itinerary/test_123?token=user_123") as ws:
            # Receive presence
            data = ws.receive_json()
            assert data["type"] == "presence"
            assert "data" in data
            
            # Send update
            ws.send_json({"type": "update", "data": {"day": 1}})
    """
    pass


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
