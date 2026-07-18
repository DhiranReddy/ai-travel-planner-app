"""
Tests for map builder service and router
"""

import pytest
from datetime import datetime
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import HTTPException

from backend.services.map_builder_service import MapBuilderService, POI, Coordinate
from backend.schemas.map_builder import (
    CoordinateSchema, POISchema, NearbyPOIsRequestSchema, GeocodingSchema
)


class TestMapBuilderService:
    """Tests for MapBuilderService"""

    @pytest.fixture
    def service(self):
        s = MapBuilderService()
        s.google_maps_key = None
        return s

    # Coordinate tests
    def test_coordinate_creation(self):
        """Test Coordinate dataclass creation"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        assert coord.latitude == 40.7128
        assert coord.longitude == -74.0060
        assert coord.to_dict() == {"latitude": 40.7128, "longitude": -74.0060}

    def test_coordinate_validation(self, service):
        """Test coordinate validation"""
        valid_coord = Coordinate(latitude=0, longitude=0)
        invalid_lat = Coordinate(latitude=91, longitude=0)
        invalid_lon = Coordinate(latitude=0, longitude=181)

        # Validate valid coordinate
        assert service.validate_poi_coordinates(
            POI(
                id="1", name="Test", coordinate=valid_coord,
                address="Test", place_id="1", category="test"
            )
        )

    # Distance calculation tests
    def test_haversine_distance(self, service):
        """Test Haversine distance calculation"""
        # Distance between NYC (40.7128, -74.0060) and LA (34.0522, -118.2437)
        distance = service._haversine_distance(
            40.7128, -74.0060, 34.0522, -118.2437
        )
        # Should be approximately 3944 km
        assert 3900 < distance < 4000

    def test_haversine_distance_same_point(self, service):
        """Test Haversine distance for same point"""
        distance = service._haversine_distance(40.7128, -74.0060, 40.7128, -74.0060)
        assert distance == 0

    # Mock geocoding tests
    def test_mock_geocode(self, service):
        """Test mock geocoding"""
        coord = service._mock_geocode("Central Park, NYC")
        assert -90 <= coord.latitude <= 90
        assert -180 <= coord.longitude <= 180
        # Same address should produce same coordinates
        coord2 = service._mock_geocode("Central Park, NYC")
        assert coord.latitude == coord2.latitude
        assert coord.longitude == coord2.longitude

    def test_mock_geocode_different_addresses(self, service):
        """Test that different addresses produce different coordinates"""
        coord1 = service._mock_geocode("NYC")
        coord2 = service._mock_geocode("LA")
        assert coord1.latitude != coord2.latitude or coord1.longitude != coord2.longitude

    # Mock route calculation tests
    def test_mock_route_calculation(self, service):
        """Test mock route calculation"""
        from_coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        to_coord = Coordinate(latitude=40.7580, longitude=-73.9855)
        
        route = service._mock_route_calculation(from_coord, to_coord, "driving")
        
        assert "distance_km" in route
        assert "duration_minutes" in route
        assert "steps" in route
        assert route["distance_km"] > 0
        assert route["duration_minutes"] >= 5

    def test_mock_route_walking_mode(self, service):
        """Test mock route calculation with walking mode"""
        from_coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        to_coord = Coordinate(latitude=40.7580, longitude=-73.9855)
        
        route_drive = service._mock_route_calculation(from_coord, to_coord, "driving")
        route_walk = service._mock_route_calculation(from_coord, to_coord, "walking")
        
        # Walking should take longer than driving
        assert route_walk["duration_minutes"] > route_drive["duration_minutes"]

    # Mock nearby POIs tests
    def test_mock_nearby_pois_restaurant(self, service):
        """Test mock nearby POIs for restaurants"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        pois = service._mock_nearby_pois(coord, "restaurant")
        
        assert len(pois) > 0
        for poi in pois:
            assert "name" in poi
            assert "latitude" in poi
            assert "longitude" in poi
            assert "address" in poi
            assert poi["type"] == "restaurant"

    def test_mock_nearby_pois_attraction(self, service):
        """Test mock nearby POIs for attractions"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        pois = service._mock_nearby_pois(coord, "attraction")
        
        assert len(pois) > 0
        for poi in pois:
            assert poi["type"] == "attraction"

    def test_mock_nearby_pois_unknown_type(self, service):
        """Test mock nearby POIs for unknown type"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        pois = service._mock_nearby_pois(coord, "unknown_type")
        
        assert pois == []

    # POI creation tests
    def test_poi_creation(self):
        """Test POI dataclass creation"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        poi = POI(
            id="1",
            name="Central Park",
            coordinate=coord,
            address="NYC, USA",
            place_id="place_123",
            category="attraction",
            duration_minutes=120
        )
        
        assert poi.id == "1"
        assert poi.name == "Central Park"
        assert poi.duration_minutes == 120
        
        poi_dict = poi.to_dict()
        assert poi_dict["name"] == "Central Park"
        assert poi_dict["category"] == "attraction"

    # Route optimization tests
    @pytest.mark.asyncio
    async def test_optimize_route_single_poi(self, service):
        """Test optimize route with single POI (should return as is)"""
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        pois = [
            POI(
                id="1", name="Central Park", coordinate=coord,
                address="NYC", place_id="1", category="attraction"
            )
        ]
        
        optimized, segments = await service.optimize_route(pois, datetime.now())
        
        assert len(optimized) == 1
        assert len(segments) == 0

    @pytest.mark.asyncio
    async def test_optimize_route_multiple_pois(self, service):
        """Test optimize route with multiple POIs"""
        pois = [
            POI(
                id="1", name="Park A", 
                coordinate=Coordinate(latitude=40.7128, longitude=-74.0060),
                address="NYC", place_id="1", category="attraction"
            ),
            POI(
                id="2", name="Park B",
                coordinate=Coordinate(latitude=40.7580, longitude=-73.9855),
                address="NYC", place_id="2", category="attraction"
            ),
            POI(
                id="3", name="Park C",
                coordinate=Coordinate(latitude=40.7489, longitude=-73.9680),
                address="NYC", place_id="3", category="attraction"
            )
        ]
        
        start_time = datetime.now()
        optimized, segments = await service.optimize_route(pois, start_time)
        
        assert len(optimized) == 3
        assert len(segments) == 2
        
        # Check route segments
        for segment in segments:
            assert segment.distance_km >= 0
            assert segment.duration_minutes > 0
            assert segment.arrival_time > segment.departure_time

    # Geocoding async tests
    @pytest.mark.asyncio
    async def test_geocode_address_no_api_key(self, service):
        """Test geocoding without API key uses mock"""
        service.google_maps_key = None
        coord = await service.geocode_address("NYC")
        
        assert coord.latitude != 0
        assert coord.longitude != 0
        assert -90 <= coord.latitude <= 90
        assert -180 <= coord.longitude <= 180

    # Route calculation async tests
    @pytest.mark.asyncio
    async def test_calculate_route_no_api_key(self, service):
        """Test route calculation without API key uses mock"""
        service.google_maps_key = None
        from_coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        to_coord = Coordinate(latitude=40.7580, longitude=-73.9855)
        
        route = await service.calculate_route(from_coord, to_coord)
        
        assert "distance_km" in route
        assert "duration_minutes" in route
        assert route["distance_km"] > 0

    # Nearby POIs async tests
    @pytest.mark.asyncio
    async def test_find_nearby_pois_no_api_key(self, service):
        """Test finding nearby POIs without API key uses mock"""
        service.google_maps_key = None
        coord = Coordinate(latitude=40.7128, longitude=-74.0060)
        
        pois = await service.find_nearby_pois(coord, poi_type="restaurant")
        
        assert isinstance(pois, list)
        if len(pois) > 0:
            assert "name" in pois[0]
            assert "latitude" in pois[0]


class TestMapBuilderSchemas:
    """Tests for map builder Pydantic schemas"""

    def test_coordinate_schema(self):
        """Test CoordinateSchema validation"""
        valid = CoordinateSchema(latitude=40.7128, longitude=-74.0060)
        assert valid.latitude == 40.7128
        assert valid.longitude == -74.0060

    def test_coordinate_schema_invalid_latitude(self):
        """Test CoordinateSchema rejects invalid latitude"""
        with pytest.raises(Exception):
            CoordinateSchema(latitude=91, longitude=0)

    def test_coordinate_schema_invalid_longitude(self):
        """Test CoordinateSchema rejects invalid longitude"""
        with pytest.raises(Exception):
            CoordinateSchema(latitude=0, longitude=181)

    def test_geocoding_schema(self):
        """Test GeocodingSchema validation"""
        valid = GeocodingSchema(address="Central Park, NYC")
        assert valid.address == "Central Park, NYC"

    def test_geocoding_schema_empty_address(self):
        """Test GeocodingSchema rejects empty address"""
        with pytest.raises(Exception):
            GeocodingSchema(address="")

    def test_nearby_pois_request_schema(self):
        """Test NearbyPOIsRequestSchema validation"""
        valid = NearbyPOIsRequestSchema(
            latitude=40.7128,
            longitude=-74.0060,
            radius_meters=5000,
            poi_type="restaurant"
        )
        assert valid.latitude == 40.7128
        assert valid.poi_type == "restaurant"

    def test_nearby_pois_request_schema_invalid_radius(self):
        """Test NearbyPOIsRequestSchema rejects invalid radius"""
        with pytest.raises(Exception):
            NearbyPOIsRequestSchema(
                latitude=40.7128,
                longitude=-74.0060,
                radius_meters=100000,  # Too large
                poi_type="restaurant"
            )


class TestMapBuilderIntegration:
    """Integration tests for map builder"""

    @pytest.mark.asyncio
    async def test_end_to_end_route_optimization(self):
        """Test complete route optimization workflow"""
        service = MapBuilderService()
        service.google_maps_key = None
        
        pois = [
            POI(
                id="rest_1", name="Restaurant A",
                coordinate=Coordinate(latitude=40.7128, longitude=-74.0060),
                address="NYC", place_id="rest1", category="restaurant"
            ),
            POI(
                id="attr_1", name="Museum",
                coordinate=Coordinate(latitude=40.7614, longitude=-73.9776),
                address="NYC", place_id="attr1", category="attraction"
            ),
            POI(
                id="rest_2", name="Restaurant B",
                coordinate=Coordinate(latitude=40.7489, longitude=-73.9680),
                address="NYC", place_id="rest2", category="restaurant"
            )
        ]
        
        start_time = datetime.now()
        optimized, segments = await service.optimize_route(pois, start_time)
        
        # Verify data integrity
        assert len(optimized) == len(pois)
        assert len(segments) == len(pois) - 1
        
        # Verify route segments connect
        for i, segment in enumerate(segments):
            assert segment.from_poi_id == optimized[i].id
            assert segment.to_poi_id == optimized[i + 1].id
