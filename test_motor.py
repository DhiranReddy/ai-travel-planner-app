import asyncio
import motor.motor_asyncio
import json
import sys

async def main():
    try:
        client = motor.motor_asyncio.AsyncIOMotorClient("mongodb://localhost:27017")
        db = client["travel_planner"]
        itin = await db["itineraries"].find_one({"trip_id": "6a54efcb167ccd9e0c79071d"})
        if not itin:
            print("No itinerary found")
            return
            
        for i, day in enumerate(itin.get("daily_schedule", [])):
            print(f"Day {i+1}:")
            print(f"  Activities: {len(day.get('activities', []))}")
            print(f"  Restaurants: {len(day.get('restaurants', []))}")
            print(f"  Attractions: {len(day.get('attractions', []))}")
            if i == 1: # Print Day 2 content to see if it's there
                print(f"  Day 2 Keys: {list(day.keys())}")
    except Exception as e:
        print(f"Error: {e}")
    finally:
        if 'client' in locals():
            client.close()

if __name__ == "__main__":
    if sys.platform == 'win32':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())
