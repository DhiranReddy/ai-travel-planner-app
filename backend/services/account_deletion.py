"""Delete a user's account and the personal data tied to it.

What happens:
- Trips the user owns are deleted with everything in them (plans, expenses, files, polls...),
  for every member, the same as deleting a trip by hand.
- On trips other people own, the user's member record stays so the group's expenses and
  balances still add up, but it is anonymised ("Former member", no email, no account link).
- Passport stamps and their photos, the passport itself, Explore posts and likes/saves,
  assistant chats, invitations to the user's email and every sign-in session are removed.
- Finally the user record itself (name, email, phone, photo, hometown) is deleted.
"""

from __future__ import annotations

from backend.utils.logging_config import logger


def anonymous_email(participant_id: str) -> str:
    """A valid but unreachable address: example.com never receives mail and can't be verified,
    so the anonymised member can't be linked to a new account or sent anything."""
    return f"former-member-{participant_id}@example.com"


async def delete_account(user) -> dict:
    from backend.models.auth_session import AuthSession
    from backend.models.chat_memory import ChatMemory
    from backend.models.explore import ExploreInteraction, PublishedItinerary
    from backend.models.invitation import Invitation
    from backend.models.participant import Participant
    from backend.models.passport import DigitalPassport, PassportStamp
    from backend.models.trip import Trip
    from backend.routers.trip import _delete_trip_data
    from backend.services.file_storage_service import file_storage

    user_id = str(user.id)
    email = (user.email or "").lower()
    counts = {"trips_deleted": 0, "memberships_anonymised": 0, "stamps_deleted": 0}

    # 1. Trips the user owns, with everything in them.
    for trip in await Trip.find({"owner_id": user_id}).to_list():
        await _delete_trip_data(str(trip.id))
        await trip.delete()
        counts["trips_deleted"] += 1

    # 2. Memberships on other people's trips: keep the row for the group's accounting, drop the identity.
    for participant in await Participant.find({"$or": [{"user_id": user_id}, {"email": email}]}).to_list():
        await Participant.get_motor_collection().update_one(
            {"_id": participant.id},
            {"$set": {"user_id": None, "name": "Former member", "email": anonymous_email(str(participant.id))}},
        )
        counts["memberships_anonymised"] += 1
    await Invitation.find({"email": email}).delete()

    # 3. Passport: stamps, their stored photos and the booklet.
    for stamp in await PassportStamp.find({"user_id": user_id}).to_list():
        if stamp.storage_key and not await file_storage.delete_file(stamp.storage_key):
            logger.error(f"[DELETE_ACCOUNT] Could not delete stamp photo {stamp.storage_key}")
        await stamp.delete()
        counts["stamps_deleted"] += 1
    await DigitalPassport.find({"user_id": user_id}).delete()

    # 4. Explore posts, likes and saves; assistant chats; every signed-in device.
    await PublishedItinerary.find({"user_id": user_id}).delete()
    await ExploreInteraction.find({"user_id": user_id}).delete()
    await ChatMemory.find({"user_id": user_id}).delete()
    await AuthSession.find({"user_id": user_id}).delete()

    # 5. The account itself.
    await user.delete()
    logger.info(f"[DELETE_ACCOUNT] Account {user_id} deleted: {counts}")
    return counts
