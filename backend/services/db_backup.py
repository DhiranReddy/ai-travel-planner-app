"""Weekly database backup to file storage (the private Backblaze bucket in production).

Each run writes backups/<UTC date>/<collection>.jsonl.gz: one document per line in canonical
Extended JSON, so types (ObjectId, dates) survive. Nothing in the app serves these keys; downloads
only follow file records in the database. Restore a collection with:

    gunzip -c trips.jsonl.gz | mongoimport --uri "$MONGODB_URL" --db travel_planner --collection trips --drop
"""

import asyncio
import gzip
import io
from datetime import datetime, timedelta, timezone

from bson import json_util
from bson.json_util import CANONICAL_JSON_OPTIONS

from backend import database
from backend.services.file_storage_service import file_storage
from backend.utils.logging_config import logger

INTERVAL = timedelta(days=7)
RETRY_AFTER = timedelta(hours=1)
CHECK_EVERY = timedelta(hours=6)
STATE = "backup_state"


def encode(docs) -> bytes:
    """Gzipped JSON lines for an iterable of documents."""
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb") as gz:
        for doc in docs:
            gz.write((json_util.dumps(doc, json_options=CANONICAL_JSON_OPTIONS) + "\n").encode())
    return buf.getvalue()


async def run_backup(db, now: datetime) -> list[str]:
    """Write every collection; returns the keys written."""
    stamp = now.strftime("%Y-%m-%d")
    keys = []
    for name in sorted(await db.list_collection_names()):
        if name.startswith("system."):
            continue
        # ponytail: one collection held in memory at a time; stream multipart uploads if the DB outgrows RAM.
        docs = await db[name].find({}).to_list(length=None)
        key = f"backups/{stamp}/{name}.jsonl.gz"
        await file_storage.save_bytes(encode(docs), key, "application/gzip")
        keys.append(key)
    return keys


async def backup_if_due(db, now: datetime | None = None) -> list[str] | None:
    """Run a backup when the weekly slot is due. The claim is atomic, so two instances
    (an old and a new one overlap during a deploy) never both run it.
    ponytail: old backups are kept, not pruned; a few small files a week. Prune when the bucket grows."""
    now = now or datetime.now(timezone.utc)
    state = db[STATE]
    await state.update_one({"_id": "weekly"}, {"$setOnInsert": {"next_run": now}}, upsert=True)
    claimed = await state.find_one_and_update(
        {"_id": "weekly", "next_run": {"$lte": now}},
        {"$set": {"next_run": now + INTERVAL}},
    )
    if not claimed:
        return None
    try:
        keys = await run_backup(db, now)
    except Exception:
        await state.update_one({"_id": "weekly"}, {"$set": {"next_run": now + RETRY_AFTER}})
        raise
    await state.update_one({"_id": "weekly"}, {"$set": {"last_run": now, "last_keys": len(keys)}})
    logger.info("Weekly backup written: %d collections under backups/%s/", len(keys), now.strftime("%Y-%m-%d"))
    return keys


async def weekly_loop() -> None:
    await asyncio.sleep(120)  # let startup and the first requests settle
    while True:
        if database.is_connected and database.database is not None:
            try:
                await backup_if_due(database.database)
            except Exception:
                logger.exception("Weekly backup failed; retrying in an hour")
        await asyncio.sleep(CHECK_EVERY.total_seconds())
