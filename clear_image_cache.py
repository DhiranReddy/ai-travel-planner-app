import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
import certifi
import os
from dotenv import load_dotenv

load_dotenv('backend/.env')
MONGO_URL = os.getenv('MONGODB_URL')
DB_NAME = os.getenv('MONGODB_DB_NAME', 'travel_planner')

async def clear():
    c = AsyncIOMotorClient(MONGO_URL, tlsCAFile=certifi.where())
    db = c[DB_NAME]
    result = await db['image_cache'].delete_many({})
    print(f'Deleted {result.deleted_count} stale cache entries')
    c.close()

asyncio.run(clear())
