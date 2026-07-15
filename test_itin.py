import asyncio
from motor.motor_asyncio import AsyncIOMotorClient

async def run():
    client = AsyncIOMotorClient("mongodb://localhost:27017")
    db = client["travel_planner"]
    itin = await db["itineraries"].find_one({"trip_id": "6a54efcb167ccd9e0c79071d"})
    for i, day in enumerate(itin.get("daily_schedule", [])):
        print(f"Day {i+1}:")
        print(f"  Activities: {len(day.get('activities', []))}")
        print(f"  Restaurants: {len(day.get('restaurants', []))}")
        print(f"  Attractions: {len(day.get('attractions', []))}")

asyncio.run(run())
