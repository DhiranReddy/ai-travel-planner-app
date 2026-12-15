"""
Database configuration and MongoDB connection
"""

import asyncio
from urllib.parse import parse_qs, urlparse
from motor.motor_asyncio import AsyncIOMotorClient
from beanie import init_beanie
from backend.utils.config import config
from backend.utils.logging_config import logger

# MongoDB client
client = None
database = None
is_connected = False
_retry_task = None


def _mongo_client_options(url: str) -> dict:
    """Use the system CA bundle only for Mongo connections that enable TLS."""
    parsed = urlparse(url)
    query = {key.lower(): values for key, values in parse_qs(parsed.query).items()}
    tls_requested = parsed.scheme == "mongodb+srv" or any(
        value.lower() == "true"
        for key in ("tls", "ssl")
        for value in query.get(key, [])
    )
    if not tls_requested:
        return {}

    import certifi

    return {"tlsCAFile": certifi.where()}


async def _init_beanie(db) -> None:
    """Run beanie initialisation against an already-open database."""
    from backend.models.itinerary import Itinerary
    from backend.models.participant import Participant
    from backend.models.questionnaire import Questionnaire, QuestionnaireResponse
    from backend.models.trip import Trip
    from backend.models.user import User
    from backend.models.invitation import Invitation
    from backend.models.file import File
    from backend.models.expense import Expense
    from backend.models.packing_list import PackingItem
    from backend.models.weather import DailyForecast
    from backend.models.chat_memory import ChatMemory
    from backend.models.settlement_transfer import SettlementTransfer
    from backend.models.group_vote import GroupVote
    from backend.models.image_cache import ImageCache
    from backend.models.explore import PublishedItinerary, ExploreInteraction
    from backend.models.passport import PassportStamp, DigitalPassport
    from backend.models.advanced_expense import AdvancedExpense
    from backend.models.auth_session import AuthSession

    await init_beanie(
        database=db,
        document_models=[
            User,
            Trip,
            Participant,
            Questionnaire,
            QuestionnaireResponse,
            Itinerary,
            Invitation,
            File,
            Expense,
            PackingItem,
            DailyForecast,
            ChatMemory,
            SettlementTransfer,
            GroupVote,
            ImageCache,
            PublishedItinerary,
            ExploreInteraction,
            PassportStamp,
            DigitalPassport,
            AdvancedExpense,
            AuthSession,
        ],
    )


async def _try_connect() -> bool:
    """Attempt one connection. Returns True on success."""
    global client, database, is_connected
    c = None
    try:
        c = AsyncIOMotorClient(
            config.MONGODB_URL,
            serverSelectionTimeoutMS=20_000,
            **_mongo_client_options(config.MONGODB_URL),
        )
        db = c[config.MONGODB_DB_NAME]
        await _init_beanie(db)
        client = c
        database = db
        is_connected = True
        logger.info(f"Connected to MongoDB database: {config.MONGODB_DB_NAME}")
        return True
    except Exception as exc:
        logger.error(f"MongoDB connection attempt failed: {exc}")
        if c is not None:
            c.close()  # otherwise each retry leaves a client polling in the background
        return False


async def _retry_loop() -> None:
    """Background task: keep retrying until connected."""
    attempt = 0
    while not is_connected:
        attempt += 1
        wait = min(30 * attempt, 120)   # 30s, 60s, 90s, then cap at 120s
        logger.info(f"Retrying MongoDB connection in {wait}s (attempt {attempt})…")
        await asyncio.sleep(wait)
        if not is_connected:
            await _try_connect()


async def connect_to_mongo() -> None:
    """
    Start-up hook.  Tries once immediately; if it fails the server still
    starts and a background task keeps retrying.
    """
    global _retry_task
    success = await _try_connect()
    if not success:
        logger.warning(
            "MongoDB unavailable at startup — server will keep running and "
            "retry in the background.  API calls requiring the database will "
            "return 503 until the connection is established."
        )
        _retry_task = asyncio.create_task(_retry_loop())


async def close_mongo_connection() -> None:
    """Shutdown hook."""
    global client, _retry_task, is_connected
    if _retry_task and not _retry_task.done():
        _retry_task.cancel()
    if client:
        client.close()
        is_connected = False
        logger.info("Closed MongoDB connection")


def get_database():
    """Return the active database, or None if not yet connected."""
    return database

def check_db_connected() -> bool:
    """Check if the database is currently connected."""
    return is_connected
