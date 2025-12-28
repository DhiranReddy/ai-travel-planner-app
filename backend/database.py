"""
Database configuration and MongoDB connection
"""

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from beanie import init_beanie
from utils.config import config
from utils.logging_config import logger
from typing import Optional

# MongoDB client
client: Optional[AsyncIOMotorClient] = None
database: Optional[AsyncIOMotorDatabase] = None


async def connect_to_mongo():
    """Connect to MongoDB"""
    global client, database
    try:
        client = AsyncIOMotorClient(config.MONGODB_URL)
        database = client[config.MONGODB_DB_NAME]
        
        # Import all models
        from models.itinerary import Itinerary
        from models.participant import Participant
        from models.questionnaire import Questionnaire, QuestionnaireResponse
        from models.trip import Trip
        from models.user import User
        from models.invitation import Invitation
        from models.file import File
        
        # Initialize beanie with all models
        await init_beanie(
            database=database,
            document_models=[
                User,
                Trip,
                Participant,
                Questionnaire,
                QuestionnaireResponse,
                Itinerary,
                Invitation,
                File
            ]
        )
        
        logger.info(f"Connected to MongoDB database: {config.MONGODB_DB_NAME}")
    except Exception as e:
        logger.error(f"Failed to connect to MongoDB: {str(e)}")
        raise


async def close_mongo_connection():
    """Close MongoDB connection"""
    global client
    if client:
        client.close()
        logger.info("Closed MongoDB connection")


def get_database():
    """Get database instance"""
    return database
