import gzip
from datetime import datetime, timezone

from bson import ObjectId, json_util

from backend.services.db_backup import encode


def test_backup_lines_round_trip_with_types():
    docs = [
        {"_id": ObjectId(), "name": "Goa", "start": datetime(2026, 12, 28, tzinfo=timezone.utc), "cost": 12.5},
        {"_id": ObjectId(), "nested": {"tags": ["a", "b"]}, "note": "line\nbreak"},
    ]
    lines = gzip.decompress(encode(docs)).decode().splitlines()
    assert len(lines) == 2
    back = [json_util.loads(line, json_options=json_util.CANONICAL_JSON_OPTIONS.with_options(tz_aware=True)) for line in lines]
    assert back[0]["_id"] == docs[0]["_id"] and isinstance(back[0]["_id"], ObjectId)
    assert back[0]["start"] == docs[0]["start"]
    assert back[1] == docs[1]
    assert gzip.decompress(encode([])) == b""
